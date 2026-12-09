import React from 'react';
import { redirect } from 'next/navigation';
import { getCurrentUserProfile } from '@/lib/actions/profile';
import { SettingsClient } from './SettingsClient';

export const instant = false;

export default async function SettingsPage() {
  const { data: profile } = await getCurrentUserProfile();

  if (!profile) {
    redirect('/login?redirect=/settings');
  }

  return <SettingsClient profile={profile} />;
}

