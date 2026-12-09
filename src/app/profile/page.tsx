import React from 'react';
import { redirect } from 'next/navigation';
import { getCurrentUserProfile } from '@/lib/actions/profile';
import { getMyPendingInvitations } from '@/lib/actions/organization-members';
import { ProfileClient } from './ProfileClient';

export const instant = false;

export default async function ProfilePage() {
  const [{ data: profile, error }, { invitations }] = await Promise.all([
    getCurrentUserProfile(),
    getMyPendingInvitations(),
  ]);

  if (!profile) {
    redirect('/login?redirect=/profile');
  }

  return (
    <ProfileClient
      initialProfile={profile}
      initialError={error}
      pendingInvitations={invitations}
    />
  );
}

