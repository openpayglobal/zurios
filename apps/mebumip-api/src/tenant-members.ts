import { randomUUID } from "node:crypto";
import type { FastifyInstance } from "fastify";
import { ObjectId, type Db } from "mongodb";
import { z } from "zod";
import { resolvePrincipal } from "./auth.js";
import { appendAuditEventInTransaction, hashToken, hasTenantPermission, TENANT_ROLES, type TenantRole } from "./security.js";
import { sendTenantInvitationEmail } from "./mail.js";

const invitationSchema = z.object({
  email: z.string().email().max(254),
  role: z.enum(["tenant_admin", "publisher", "advertiser", "support_agent", "viewer"]),
});
const acceptSchema = z.object({ token: z.string().min(40).max(200) });
const updateSchema = z.object({ role: z.enum(["tenant_admin", "publisher", "advertiser", "support_agent", "viewer"]), status: z.enum(["active", "suspended"]).optional() });

export function registerTenantMemberRoutes(app: FastifyInstance, db: Db): void {
  app.get("/v1/tenants/:tenantId/members", async (request, reply) => {
    const resolved = await resolvePrincipal(db, request);
    if (!resolved) return reply.code(401).send({ error: "UNAUTHORIZED" });
    const { tenantId } = request.params as { tenantId: string };
    if (!ObjectId.isValid(tenantId) || !hasTenantPermission(resolved.principal, tenantId, "tenant:members:read")) {
      return reply.code(403).send({ error: "TENANT_ACCESS_DENIED" });
    }
    const [members, invitations] = await Promise.all([
      db.collection("memberships").find({ tenantId, status: { $in: ["active", "suspended"] } }).limit(200).toArray(),
      db.collection("tenantInvitations").find({ tenantId, acceptedAt: { $exists: false }, revokedAt: { $exists: false }, expiresAt: { $gt: new Date() } }, { projection: { tokenHash: 0 } }).limit(100).toArray(),
    ]);
    return reply.send({
      members: members.map((member) => ({ id: String(member._id), userId: member.userId, role: member.role, status: member.status, createdAt: member.createdAt })),
      invitations: invitations.map((invite) => ({ id: String(invite._id), email: invite.email, role: invite.role, expiresAt: invite.expiresAt })),
    });
  });

  app.post("/v1/tenants/:tenantId/invitations", async (request, reply) => {
    const resolved = await resolvePrincipal(db, request);
    if (!resolved) return reply.code(401).send({ error: "UNAUTHORIZED" });
    const { tenantId } = request.params as { tenantId: string };
    if (!ObjectId.isValid(tenantId) || !hasTenantPermission(resolved.principal, tenantId, "tenant:members:write")) {
      return reply.code(403).send({ error: "TENANT_ACCESS_DENIED" });
    }
    if (!resolved.stepUpUntil || resolved.stepUpUntil.getTime() <= Date.now()) {
      return reply.code(403).send({ error: "STEP_UP_REQUIRED", action: "POST /v1/auth/step-up" });
    }
    const parsed = invitationSchema.safeParse(request.body);
    if (!parsed.success) return reply.code(400).send({ error: "INVALID_REQUEST", details: parsed.error.flatten() });
    const email = parsed.data.email.trim().toLowerCase();
    const token = randomUUID().replaceAll("-", "") + randomUUID().replaceAll("-", "");
    const now = new Date();
    const expiresAt = new Date(now.getTime() + 72 * 60 * 60 * 1000);
    const session = db.client.startSession();
    let invitationId = "";
    let tenantName = "";
    try {
      await session.withTransaction(async () => {
        const tenant = await db.collection("tenants").findOne({ _id: new ObjectId(tenantId), status: "active" }, { session });
        if (!tenant) throw new Error("TENANT_NOT_FOUND");
        const user = await db.collection("users").findOne({ normalizedEmail: email, status: "active" }, { session });
        if (user) {
          const existing = await db.collection("memberships").findOne({ tenantId, userId: String(user._id), status: "active" }, { session });
          if (existing) throw new Error("USER_ALREADY_MEMBER");
        }
        await db.collection("tenantInvitations").updateMany(
          { tenantId, email, pendingKey: { $type: "string" }, acceptedAt: { $exists: false }, revokedAt: { $exists: false }, expiresAt: { $lte: now } },
          { $unset: { pendingKey: "" } },
          { session },
        );
        const pending = await db.collection("tenantInvitations").findOne({
          tenantId, email, acceptedAt: { $exists: false }, revokedAt: { $exists: false }, expiresAt: { $gt: now },
        }, { session });
        if (pending) throw new Error("INVITATION_ALREADY_PENDING");
        const inserted = await db.collection("tenantInvitations").insertOne({
          tenantId, email, role: parsed.data.role, tokenHash: hashToken(token), pendingKey: hashToken(`${tenantId}:${email}`),
          invitedBy: resolved.principal.userId, createdAt: now, expiresAt,
        }, { session });
        invitationId = String(inserted.insertedId);
        tenantName = String(tenant.name);
        await appendAuditEventInTransaction(db, {
          actorUserId: resolved.principal.userId,
          action: "tenant.invitation.created",
          targetType: "tenant_invitation",
          targetId: invitationId,
          tenantId,
          outcome: "success",
          correlationId: request.id,
        }, session);
      }, { readConcern: { level: "snapshot" }, writeConcern: { w: "majority" }, readPreference: "primary" });
    } catch (error) {
      if (error instanceof Error && error.message === "TENANT_NOT_FOUND") return reply.code(404).send({ error: error.message });
      if (error instanceof Error && error.message === "USER_ALREADY_MEMBER") return reply.code(409).send({ error: error.message });
      if (error instanceof Error && error.message === "INVITATION_ALREADY_PENDING") return reply.code(409).send({ error: error.message });
      if (typeof error === "object" && error !== null && "code" in error && error.code === 11000) return reply.code(409).send({ error: "INVITATION_ALREADY_PENDING" });
      throw error;
    } finally {
      await session.endSession();
    }

    const delivery = await sendTenantInvitationEmail({ to: email, tenantName, role: parsed.data.role, token, expiresAt });
    if (!delivery.delivered) {
      const revokeSession = db.client.startSession();
      try {
        await revokeSession.withTransaction(async () => {
          const revokedAt = new Date();
          const revoked = await db.collection("tenantInvitations").updateOne(
            { _id: new ObjectId(invitationId), acceptedAt: { $exists: false }, revokedAt: { $exists: false } },
            { $set: { revokedAt, revokeReason: "email_delivery_failed" }, $unset: { pendingKey: "" } },
            { session: revokeSession },
          );
          if (revoked.modifiedCount === 1) {
            await appendAuditEventInTransaction(db, {
              actorUserId: resolved.principal.userId,
              action: "tenant.invitation.delivery_failed",
              targetType: "tenant_invitation",
              targetId: invitationId,
              tenantId,
              outcome: "failure",
              correlationId: request.id,
            }, revokeSession);
          }
        }, { readConcern: { level: "snapshot" }, writeConcern: { w: "majority" }, readPreference: "primary" });
      } finally {
        await revokeSession.endSession();
      }
      return reply.code(503).send({ error: "INVITATION_DELIVERY_UNAVAILABLE" });
    }
    return reply.code(201).send({ invitationId, email, role: parsed.data.role, expiresAt, delivery: delivery.provider });
  });

  app.post("/v1/tenant-invitations/accept", async (request, reply) => {
    const resolved = await resolvePrincipal(db, request);
    if (!resolved) return reply.code(401).send({ error: "UNAUTHORIZED" });
    const parsed = acceptSchema.safeParse(request.body);
    if (!parsed.success) return reply.code(400).send({ error: "INVALID_REQUEST" });

    const now = new Date();
    const session = db.client.startSession();
    let acceptedTenantId = "";
    let acceptedRole: TenantRole | undefined;
    try {
      await session.withTransaction(async () => {
        const invitation = await db.collection("tenantInvitations").findOne({
          tokenHash: hashToken(parsed.data.token),
          acceptedAt: { $exists: false },
          revokedAt: { $exists: false },
          expiresAt: { $gt: now },
        }, { session });
        if (!invitation) throw new Error("INVITATION_INVALID_OR_EXPIRED");
        if (!ObjectId.isValid(String(invitation.tenantId))) throw new Error("TENANT_NOT_ACTIVE");
        const tenant = await db.collection("tenants").findOne({
          _id: new ObjectId(String(invitation.tenantId)),
          status: "active",
        }, { session });
        if (!tenant) throw new Error("TENANT_NOT_ACTIVE");

        const user = await db.collection("users").findOne({
          _id: new ObjectId(resolved.principal.userId),
          status: "active",
        }, { session });
        if (!user || user.normalizedEmail !== invitation.email) throw new Error("INVITATION_EMAIL_MISMATCH");
        if (!TENANT_ROLES.includes(invitation.role as TenantRole) || invitation.role === "tenant_owner") {
          throw new Error("INVITATION_ROLE_INVALID");
        }

        const membership = await db.collection("memberships").updateOne(
          { tenantId: String(invitation.tenantId), userId: resolved.principal.userId },
          { $set: { role: invitation.role, status: "active", updatedAt: now }, $setOnInsert: { createdAt: now } },
          { upsert: true, session },
        );
        const consumed = await db.collection("tenantInvitations").updateOne(
          {
            _id: invitation._id,
            acceptedAt: { $exists: false },
            revokedAt: { $exists: false },
            expiresAt: { $gt: now },
          },
          { $set: { acceptedAt: now, acceptedBy: resolved.principal.userId }, $unset: { pendingKey: "" } },
          { session },
        );
        if (consumed.modifiedCount !== 1) throw new Error("INVITATION_ALREADY_USED");

        acceptedTenantId = String(invitation.tenantId);
        acceptedRole = invitation.role as TenantRole;
        await appendAuditEventInTransaction(db, {
          actorUserId: resolved.principal.userId,
          action: "tenant.invitation.accepted",
          targetType: "tenant_membership",
          targetId: resolved.principal.userId,
          tenantId: acceptedTenantId,
          outcome: "success",
          correlationId: request.id,
          metadata: { role: acceptedRole, membershipUpserted: membership.upsertedCount === 1 },
        }, session);
      }, { readConcern: { level: "snapshot" }, writeConcern: { w: "majority" }, readPreference: "primary" });
    } catch (error) {
      if (error instanceof Error && error.message === "INVITATION_INVALID_OR_EXPIRED") return reply.code(404).send({ error: error.message });
      if (error instanceof Error && error.message === "INVITATION_EMAIL_MISMATCH") return reply.code(403).send({ error: error.message });
      if (error instanceof Error && error.message === "INVITATION_ROLE_INVALID") return reply.code(400).send({ error: error.message });
      if (error instanceof Error && error.message === "TENANT_NOT_ACTIVE") return reply.code(409).send({ error: error.message });
      if (error instanceof Error && error.message === "INVITATION_ALREADY_USED") return reply.code(409).send({ error: error.message });
      request.log.error({ err: error, correlationId: request.id }, "Tenant invitation acceptance failed");
      return reply.code(500).send({ error: "INVITATION_ACCEPTANCE_FAILED" });
    } finally {
      await session.endSession();
    }
    return reply.send({ status: "accepted", tenantId: acceptedTenantId, role: acceptedRole });
  });

  app.patch("/v1/tenants/:tenantId/members/:userId", async (request, reply) => {
    const resolved = await resolvePrincipal(db, request);
    if (!resolved) return reply.code(401).send({ error: "UNAUTHORIZED" });
    const { tenantId, userId } = request.params as { tenantId: string; userId: string };
    if (!ObjectId.isValid(tenantId) || !ObjectId.isValid(userId) || !hasTenantPermission(resolved.principal, tenantId, "tenant:members:write")) {
      return reply.code(403).send({ error: "TENANT_ACCESS_DENIED" });
    }
    if (userId === resolved.principal.userId) return reply.code(409).send({ error: "SELF_ROLE_CHANGE_NOT_ALLOWED" });
    if (!resolved.stepUpUntil || resolved.stepUpUntil.getTime() <= Date.now()) {
      return reply.code(403).send({ error: "STEP_UP_REQUIRED", action: "POST /v1/auth/step-up" });
    }
    const parsed = updateSchema.safeParse(request.body);
    if (!parsed.success) return reply.code(400).send({ error: "INVALID_REQUEST", details: parsed.error.flatten() });
    const now = new Date();
    const session = db.client.startSession();
    try {
      await session.withTransaction(async () => {
        const result = await db.collection("memberships").updateOne(
          { tenantId, userId, role: { $ne: "tenant_owner" } },
          { $set: { ...parsed.data, updatedAt: now } },
          { session },
        );
        if (!result.matchedCount) throw new Error("MEMBERSHIP_NOT_FOUND_OR_PROTECTED");
        await appendAuditEventInTransaction(db, {
          actorUserId: resolved.principal.userId,
          action: "tenant.membership.updated",
          targetType: "tenant_membership",
          targetId: userId,
          tenantId,
          outcome: "success",
          correlationId: request.id,
        }, session);
      }, { readConcern: { level: "snapshot" }, writeConcern: { w: "majority" }, readPreference: "primary" });
    } catch (error) {
      if (error instanceof Error && error.message === "MEMBERSHIP_NOT_FOUND_OR_PROTECTED") return reply.code(404).send({ error: error.message });
      throw error;
    } finally {
      await session.endSession();
    }
    return reply.send({ status: "updated" });
  });

  app.delete("/v1/tenants/:tenantId/invitations/:invitationId", async (request, reply) => {
    const resolved = await resolvePrincipal(db, request);
    if (!resolved) return reply.code(401).send({ error: "UNAUTHORIZED" });
    const { tenantId, invitationId } = request.params as { tenantId: string; invitationId: string };
    if (!ObjectId.isValid(tenantId) || !ObjectId.isValid(invitationId) || !hasTenantPermission(resolved.principal, tenantId, "tenant:members:write")) {
      return reply.code(403).send({ error: "TENANT_ACCESS_DENIED" });
    }
    if (!resolved.stepUpUntil || resolved.stepUpUntil.getTime() <= Date.now()) {
      return reply.code(403).send({ error: "STEP_UP_REQUIRED", action: "POST /v1/auth/step-up" });
    }
    const revokedAt = new Date();
    const session = db.client.startSession();
    try {
      await session.withTransaction(async () => {
        const result = await db.collection("tenantInvitations").updateOne(
          { _id: new ObjectId(invitationId), tenantId, acceptedAt: { $exists: false }, revokedAt: { $exists: false } },
          { $set: { revokedAt, revokedBy: resolved.principal.userId }, $unset: { pendingKey: "" } },
          { session },
        );
        if (!result.matchedCount) throw new Error("PENDING_INVITATION_NOT_FOUND");
        await appendAuditEventInTransaction(db, {
          actorUserId: resolved.principal.userId,
          action: "tenant.invitation.revoked",
          targetType: "tenant_invitation",
          targetId: invitationId,
          tenantId,
          outcome: "success",
          correlationId: request.id,
        }, session);
      }, { readConcern: { level: "snapshot" }, writeConcern: { w: "majority" }, readPreference: "primary" });
    } catch (error) {
      if (error instanceof Error && error.message === "PENDING_INVITATION_NOT_FOUND") return reply.code(404).send({ error: error.message });
      throw error;
    } finally {
      await session.endSession();
    }
    return reply.code(204).send();
  });

  app.delete("/v1/tenants/:tenantId/members/:userId", async (request, reply) => {
    const resolved = await resolvePrincipal(db, request);
    if (!resolved) return reply.code(401).send({ error: "UNAUTHORIZED" });
    const { tenantId, userId } = request.params as { tenantId: string; userId: string };
    if (!ObjectId.isValid(tenantId) || !ObjectId.isValid(userId) || !hasTenantPermission(resolved.principal, tenantId, "tenant:members:write")) {
      return reply.code(403).send({ error: "TENANT_ACCESS_DENIED" });
    }
    if (!resolved.stepUpUntil || resolved.stepUpUntil.getTime() <= Date.now()) {
      return reply.code(403).send({ error: "STEP_UP_REQUIRED", action: "POST /v1/auth/step-up" });
    }
    const removedAt = new Date();
    const session = db.client.startSession();
    try {
      await session.withTransaction(async () => {
        const result = await db.collection("memberships").updateOne(
          { tenantId, userId, role: { $ne: "tenant_owner" }, status: "active" },
          { $set: { status: "removed", removedAt, removedBy: resolved.principal.userId } },
          { session },
        );
        if (!result.matchedCount) throw new Error("MEMBERSHIP_NOT_FOUND_OR_PROTECTED");
        await appendAuditEventInTransaction(db, {
          actorUserId: resolved.principal.userId,
          action: "tenant.membership.removed",
          targetType: "tenant_membership",
          targetId: userId,
          tenantId,
          outcome: "success",
          correlationId: request.id,
        }, session);
      }, { readConcern: { level: "snapshot" }, writeConcern: { w: "majority" }, readPreference: "primary" });
    } catch (error) {
      if (error instanceof Error && error.message === "MEMBERSHIP_NOT_FOUND_OR_PROTECTED") return reply.code(404).send({ error: error.message });
      throw error;
    } finally {
      await session.endSession();
    }
    return reply.code(204).send();
  });
}
