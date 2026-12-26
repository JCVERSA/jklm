import { useCallback, useState } from 'react';
import { AVATAR_COLORS, AVATAR_OPTIONS } from '../data/avatars';
import type { GuestProfile } from '../shared/types';

const STORAGE_KEY = 'bombparty_guest_profile_v1';

function isValidAvatarId(id?: string): id is string {
  if (!id) return false;
  if (id.startsWith('data:image/')) return true;
  return AVATAR_OPTIONS.some((a) => a.id === id);
}

function createDefaultProfile(): GuestProfile {
  const randomSuffix = Math.floor(100 + Math.random() * 899);
  const avatar = AVATAR_OPTIONS[Math.floor(Math.random() * AVATAR_OPTIONS.length)];
  const color = AVATAR_COLORS[Math.floor(Math.random() * AVATAR_COLORS.length)];
  return {
    id: `p_${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36).slice(-4)}`,
    name: `Guest${randomSuffix}`,
    avatarId: avatar.id,
    color,
  };
}

function loadProfile(): GuestProfile {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<GuestProfile>;
      if (parsed.id && parsed.name) {
        const fallbackAvatar = AVATAR_OPTIONS[0].id;
        return {
          id: parsed.id,
          name: parsed.name.slice(0, 18),
          avatarId: isValidAvatarId(parsed.avatarId) ? parsed.avatarId : fallbackAvatar,
          color: parsed.color ?? '#F59E0B',
        };
      }
    }
  } catch {
    // ignore storage failures
  }
  const fresh = createDefaultProfile();
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(fresh));
  } catch {
    // ignore
  }
  return fresh;
}

export function useGuestProfile() {
  const [profile, setProfile] = useState<GuestProfile>(() => loadProfile());

  const updateProfile = useCallback((patch: Partial<Omit<GuestProfile, 'id'>>) => {
    setProfile((prev) => {
      const next: GuestProfile = {
        ...prev,
        ...patch,
        name: (patch.name !== undefined ? patch.name : prev.name).slice(0, 18),
      };
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  return { profile, updateProfile };
}
