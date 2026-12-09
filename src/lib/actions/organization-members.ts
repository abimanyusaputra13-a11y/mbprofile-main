'use server';

import crypto from 'node:crypto';
import { revalidatePath } from 'next/cache';
import {
  ORGANIZATION_ROLES,
  type OrganizationRole,
  type ServerSupabaseClient,
  requireAuthenticatedUser,
  requirePermission,
} from '@/lib/auth';
import { logSecurityEvent, logServerError, toSafeErrorMessage } from '@/lib/errors';
import { isValidUuid, validateEmail } from '@/lib/validation';
import type {
  OrganizationInvitationRow,
  OrganizationMemberWithProfile,
} from '@/types/organization';
import type { OrgActionState } from './organizations';

const VALID_ROLES = new Set<string>(ORGANIZATION_ROLES);

function getActorOrgRole(
  memberships: { organizationId: string; role: OrganizationRole }[],
  organizationId: string,
  isPlatformAdmin: boolean
): OrganizationRole | 'platform_admin' | null {
  if (isPlatformAdmin) return 'platform_admin';
  return memberships.find((m) => m.organizationId === organizationId)?.role ?? null;
}

async function logMemberAudit(
  supabase: ServerSupabaseClient,
  entry: {
    organizationId: string;
    actorId: string;
    action: string;
    targetType: string;
    targetId: string;
    metadata?: Record<string, unknown>;
  }
) {
  const { error } = await supabase.from('organization_audit_logs').insert({
    organization_id: entry.organizationId,
    actor_id: entry.actorId,
    action: entry.action,
    target_type: entry.targetType,
    target_id: entry.targetId,
    metadata: entry.metadata ?? {},
  });
  if (error) {
    logServerError('logMemberAudit', error, { action: entry.action });
  }
}

export async function getOrganizationMembersAndInvitations(organizationId: string): Promise<{
  members: OrganizationMemberWithProfile[];
  invitations: OrganizationInvitationRow[];
  error?: string;
}> {
  if (!isValidUuid(organizationId)) {
    return { members: [], invitations: [], error: 'ID organisasi tidak valid.' };
  }

  const auth = await requirePermission('organization.view', {
    organizationId,
    actionName: 'getOrganizationMembersAndInvitations',
  });
  if (!auth.authorized) {
    return { members: [], invitations: [], error: auth.error };
  }

  const { data: membersRaw, error: memErr } = await auth.supabase
    .from('organization_members')
    .select('id, organization_id, user_id, role, membership_status, joined_at')
    .eq('organization_id', organizationId)
    .eq('membership_status', 'active')
    .order('joined_at', { ascending: true });

  if (memErr) {
    logServerError('getOrganizationMembers', memErr, { organizationId });
    return { members: [], invitations: [], error: 'Gagal memuat daftar anggota.' };
  }

  const userIds = (membersRaw || []).map((m) => m.user_id);
  const profilesMap = new Map<
    string,
    {
      full_name: string;
      student_id_number: string | null;
      study_program: string | null;
      avatar_url: string | null;
    }
  >();

  if (userIds.length > 0) {
    const { data: profiles } = await auth.supabase
      .from('profiles')
      .select('id, full_name, student_id_number, study_program, avatar_url')
      .in('id', userIds);

    for (const p of profiles || []) {
      profilesMap.set(p.id, {
        full_name: p.full_name,
        student_id_number: p.student_id_number,
        study_program: p.study_program,
        avatar_url: p.avatar_url,
      });
    }
  }

  const members: OrganizationMemberWithProfile[] = (membersRaw || []).map((m) => ({
    id: m.id,
    organization_id: m.organization_id,
    user_id: m.user_id,
    role: m.role as OrganizationRole,
    membership_status: m.membership_status,
    joined_at: m.joined_at,
    profile: profilesMap.get(m.user_id) ?? null,
  }));

  const canManage =
    auth.context.isPlatformAdmin ||
    auth.context.organizationMemberships.some(
      (m) =>
        m.organizationId === organizationId &&
        (m.role === 'owner' || m.role === 'administrator')
    );

  let invitations: OrganizationInvitationRow[] = [];
  if (canManage) {
    const { data: invRaw } = await auth.supabase
      .from('organization_invitations')
      .select('*')
      .eq('organization_id', organizationId)
      .order('created_at', { ascending: false });

    invitations = (invRaw || []) as OrganizationInvitationRow[];
  }

  return { members, invitations };
}

export async function createOrganizationInvitationAction(
  prevState: OrgActionState | null,
  formData: FormData
): Promise<OrgActionState> {
  void prevState;

  const organizationId = String(formData.get('organizationId') || '').trim();
  if (!isValidUuid(organizationId)) return { error: 'ID organisasi tidak valid.' };

  const auth = await requirePermission('organization.manage_members', {
    organizationId,
    actionName: 'createOrganizationInvitationAction',
  });
  if (!auth.authorized) return { error: auth.error };

  const emailCheck = validateEmail(formData.get('email'), 'Email anggota');
  if (!emailCheck.valid) return { error: emailCheck.error };

  const roleRaw = String(formData.get('role') || 'member').trim();
  if (!VALID_ROLES.has(roleRaw)) {
    return { error: 'Peran organisasi tidak valid.' };
  }

  const actorRole = getActorOrgRole(
    auth.context.organizationMemberships,
    organizationId,
    auth.context.isPlatformAdmin
  );

  // Only owner or platform_admin can invite as owner
  if (roleRaw === 'owner' && actorRole !== 'owner' && actorRole !== 'platform_admin') {
    logSecurityEvent('unauthorized_owner_invite', {
      organizationId,
      actorId: auth.context.user!.id,
    });
    return { error: 'Hanya Owner organisasi yang dapat mengundang dengan peran Owner.' };
  }

  const expiresDays = Math.min(30, Math.max(1, Number(formData.get('expiresDays') || 7) || 7));
  const expiresAt = new Date(Date.now() + expiresDays * 24 * 60 * 60 * 1000).toISOString();
  const rawToken = crypto.randomBytes(24).toString('hex');
  const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');

  const { data: inv, error: invErr } = await auth.supabase
    .from('organization_invitations')
    .insert({
      organization_id: organizationId,
      invited_email: emailCheck.value.toLowerCase(),
      role: roleRaw as OrganizationRole,
      status: 'pending',
      token_hash: tokenHash,
      invited_by: auth.context.user!.id,
      expires_at: expiresAt,
    })
    .select('*')
    .single();

  if (invErr || !inv) {
    return {
      error: toSafeErrorMessage(
        invErr,
        'Gagal membuat undangan. Pastikan email belum memiliki undangan aktif.'
      ),
    };
  }

  await logMemberAudit(auth.supabase, {
    organizationId,
    actorId: auth.context.user!.id,
    action: 'invitation_created',
    targetType: 'organization_invitation',
    targetId: inv.id,
    metadata: { invitedEmail: emailCheck.value.toLowerCase(), role: roleRaw },
  });

  revalidatePath(`/organization/${organizationId}/dashboard`);

  return {
    success: true,
    message: `Undangan untuk ${emailCheck.value.toLowerCase()} sebagai ${roleRaw} berhasil dibuat (berlaku ${expiresDays} hari). Penerima dapat menerima undangan melalui halaman Profil mereka.`,
  };
}

export async function getMyPendingInvitations(): Promise<{
  invitations: (OrganizationInvitationRow & { organization_name?: string; organization_slug?: string })[];
}> {
  const auth = await requireAuthenticatedUser();
  if (!auth.authorized || !auth.context.user?.email) {
    return { invitations: [] };
  }

  const { data: invs } = await auth.supabase
    .from('organization_invitations')
    .select('*')
    .eq('status', 'pending')
    .gt('expires_at', new Date().toISOString())
    .ilike('invited_email', auth.context.user.email)
    .order('created_at', { ascending: false });

  const orgIds = Array.from(new Set((invs || []).map((i) => i.organization_id)));
  const orgMap = new Map<string, { name: string; slug: string }>();

  if (orgIds.length > 0) {
    const { data: orgs } = await auth.supabase
      .from('organizations')
      .select('id, name, slug')
      .in('id', orgIds);

    for (const o of orgs || []) {
      orgMap.set(o.id, { name: o.name, slug: o.slug });
    }
  }

  return {
    invitations: ((invs || []) as OrganizationInvitationRow[]).map((i) => ({
      ...i,
      organization_name: orgMap.get(i.organization_id)?.name,
      organization_slug: orgMap.get(i.organization_id)?.slug,
    })),
  };
}

export async function acceptOrganizationInvitationAction(
  tokenHash: string
): Promise<OrgActionState> {
  const auth = await requireAuthenticatedUser();
  if (!auth.authorized) return { error: auth.error };

  const { data: orgId, error } = await auth.supabase.rpc('accept_organization_invitation', {
    p_token_hash: tokenHash,
  });

  if (error) {
    return { error: toSafeErrorMessage(error, 'Gagal menerima undangan.') };
  }

  revalidatePath('/profile');
  if (orgId) revalidatePath(`/organization/${orgId}/dashboard`);

  return {
    success: true,
    organizationId: typeof orgId === 'string' ? orgId : undefined,
    message: 'Undangan diterima! Anda sekarang terdaftar sebagai anggota organisasi.',
  };
}

export async function declineOrganizationInvitationAction(
  tokenHash: string
): Promise<OrgActionState> {
  const auth = await requireAuthenticatedUser();
  if (!auth.authorized) return { error: auth.error };

  const { error } = await auth.supabase.rpc('decline_organization_invitation', {
    p_token_hash: tokenHash,
  });

  if (error) {
    return { error: toSafeErrorMessage(error, 'Gagal menolak undangan.') };
  }

  revalidatePath('/profile');
  return { success: true, message: 'Undangan berhasil ditolak.' };
}

export async function revokeOrganizationInvitationAction(
  organizationId: string,
  invitationId: string
): Promise<OrgActionState> {
  if (!isValidUuid(organizationId) || !isValidUuid(invitationId)) {
    return { error: 'ID tidak valid.' };
  }

  const auth = await requirePermission('organization.manage_members', {
    organizationId,
    actionName: 'revokeOrganizationInvitationAction',
  });
  if (!auth.authorized) return { error: auth.error };

  const { error } = await auth.supabase
    .from('organization_invitations')
    .update({ status: 'revoked' })
    .eq('id', invitationId)
    .eq('organization_id', organizationId)
    .eq('status', 'pending');

  if (error) return { error: toSafeErrorMessage(error, 'Gagal mencabut undangan.') };

  await logMemberAudit(auth.supabase, {
    organizationId,
    actorId: auth.context.user!.id,
    action: 'invitation_revoked',
    targetType: 'organization_invitation',
    targetId: invitationId,
  });

  revalidatePath(`/organization/${organizationId}/dashboard`);
  return { success: true, message: 'Undangan berhasil dicabut.' };
}

export async function updateMemberRoleAction(
  organizationId: string,
  memberId: string,
  newRole: OrganizationRole
): Promise<OrgActionState> {
  if (!isValidUuid(organizationId) || !isValidUuid(memberId)) {
    return { error: 'ID tidak valid.' };
  }
  if (!VALID_ROLES.has(newRole)) {
    return { error: 'Peran tidak valid.' };
  }

  const auth = await requirePermission('organization.manage_members', {
    organizationId,
    actionName: 'updateMemberRoleAction',
  });
  if (!auth.authorized) return { error: auth.error };

  const actorId = auth.context.user!.id;
  const actorRole = getActorOrgRole(
    auth.context.organizationMemberships,
    organizationId,
    auth.context.isPlatformAdmin
  );

  const { data: targetMember } = await auth.supabase
    .from('organization_members')
    .select('*')
    .eq('id', memberId)
    .eq('organization_id', organizationId)
    .eq('membership_status', 'active')
    .maybeSingle();

  if (!targetMember) {
    return { error: 'Anggota tidak ditemukan pada organisasi ini.' };
  }

  // Prevent self-modification of privileged roles
  if (targetMember.user_id === actorId && !auth.context.isPlatformAdmin) {
    logSecurityEvent('self_role_change_blocked', { organizationId, actorId });
    return { error: 'Anda tidak dapat mengubah peran Anda sendiri.' };
  }

  // Only owner or platform_admin can promote to owner or modify an existing owner
  if (
    (newRole === 'owner' || targetMember.role === 'owner') &&
    actorRole !== 'owner' &&
    actorRole !== 'platform_admin'
  ) {
    logSecurityEvent('unauthorized_owner_role_change', { organizationId, actorId });
    return { error: 'Hanya Owner organisasi yang dapat mengubah peran Owner.' };
  }

  const { error } = await auth.supabase
    .from('organization_members')
    .update({ role: newRole })
    .eq('id', memberId)
    .eq('organization_id', organizationId);

  if (error) {
    return {
      error: toSafeErrorMessage(
        error,
        'Gagal mengubah peran anggota. Pastikan organisasi tetap memiliki minimal satu Owner.'
      ),
    };
  }

  await logMemberAudit(auth.supabase, {
    organizationId,
    actorId,
    action: 'member_role_updated',
    targetType: 'organization_member',
    targetId: memberId,
    metadata: { previousRole: targetMember.role, newRole },
  });

  revalidatePath(`/organization/${organizationId}/dashboard`);
  return { success: true, message: 'Peran anggota berhasil diperbarui.' };
}

export async function removeOrganizationMemberAction(
  organizationId: string,
  memberId: string
): Promise<OrgActionState> {
  if (!isValidUuid(organizationId) || !isValidUuid(memberId)) {
    return { error: 'ID tidak valid.' };
  }

  const auth = await requirePermission('organization.manage_members', {
    organizationId,
    actionName: 'removeOrganizationMemberAction',
  });
  if (!auth.authorized) return { error: auth.error };

  const actorId = auth.context.user!.id;
  const actorRole = getActorOrgRole(
    auth.context.organizationMemberships,
    organizationId,
    auth.context.isPlatformAdmin
  );

  const { data: targetMember } = await auth.supabase
    .from('organization_members')
    .select('*')
    .eq('id', memberId)
    .eq('organization_id', organizationId)
    .eq('membership_status', 'active')
    .maybeSingle();

  if (!targetMember) return { error: 'Anggota tidak ditemukan.' };

  if (targetMember.role === 'owner' && actorRole !== 'owner' && actorRole !== 'platform_admin') {
    return { error: 'Hanya Owner organisasi yang dapat menghapus Owner lain.' };
  }

  // Trigger prevent_last_owner_loss also enforces this at DB level
  const { error } = await auth.supabase
    .from('organization_members')
    .update({ membership_status: 'removed' })
    .eq('id', memberId)
    .eq('organization_id', organizationId);

  if (error) {
    return {
      error: toSafeErrorMessage(
        error,
        'Gagal menghapus anggota. Tidak dapat menghapus Owner terakhir.'
      ),
    };
  }

  await logMemberAudit(auth.supabase, {
    organizationId,
    actorId,
    action: 'member_removed',
    targetType: 'organization_member',
    targetId: memberId,
    metadata: { removedUserId: targetMember.user_id, role: targetMember.role },
  });

  revalidatePath(`/organization/${organizationId}/dashboard`);
  return { success: true, message: 'Anggota berhasil dihapus dari organisasi.' };
}

export async function transferOrganizationOwnershipAction(
  organizationId: string,
  targetMemberId: string
): Promise<OrgActionState> {
  if (!isValidUuid(organizationId) || !isValidUuid(targetMemberId)) {
    return { error: 'ID tidak valid.' };
  }

  const auth = await requirePermission('organization.manage_members', {
    organizationId,
    actionName: 'transferOrganizationOwnershipAction',
  });
  if (!auth.authorized) return { error: auth.error };

  const actorId = auth.context.user!.id;
  const actorRole = getActorOrgRole(
    auth.context.organizationMemberships,
    organizationId,
    auth.context.isPlatformAdmin
  );

  if (actorRole !== 'owner' && actorRole !== 'platform_admin') {
    return { error: 'Hanya Owner saat ini yang dapat mentransfer kepemilikan organisasi.' };
  }

  const { data: targetMember } = await auth.supabase
    .from('organization_members')
    .select('*')
    .eq('id', targetMemberId)
    .eq('organization_id', organizationId)
    .eq('membership_status', 'active')
    .maybeSingle();

  if (!targetMember) {
    return { error: 'Anggota tujuan tidak ditemukan.' };
  }

  if (targetMember.user_id === actorId) {
    return { error: 'Anda sudah menjadi Owner organisasi ini.' };
  }

  // Promote target to owner first (so trigger never sees 0 owners)
  const { error: promoteErr } = await auth.supabase
    .from('organization_members')
    .update({ role: 'owner' })
    .eq('id', targetMemberId)
    .eq('organization_id', organizationId);

  if (promoteErr) {
    return { error: toSafeErrorMessage(promoteErr, 'Gagal mempromosikan penerima kepemilikan.') };
  }

  // Demote current owner to administrator if actor is an org member
  if (!auth.context.isPlatformAdmin) {
    await auth.supabase
      .from('organization_members')
      .update({ role: 'administrator' })
      .eq('organization_id', organizationId)
      .eq('user_id', actorId)
      .eq('membership_status', 'active');
  }

  await logMemberAudit(auth.supabase, {
    organizationId,
    actorId,
    action: 'ownership_transferred',
    targetType: 'organization_member',
    targetId: targetMemberId,
    metadata: { newOwnerUserId: targetMember.user_id },
  });

  revalidatePath(`/organization/${organizationId}/dashboard`);
  return {
    success: true,
    message: 'Kepemilikan organisasi berhasil ditransfer. Peran Anda kini menjadi Administrator.',
  };
}
