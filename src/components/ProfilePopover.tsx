import { useEffect, useRef } from 'react';
import { Upload, Volume2, VolumeX, X } from 'lucide-react';
import { AVATAR_COLORS, AVATAR_OPTIONS } from '../data/avatars';
import type { GuestProfile } from '../shared/types';
import { AvatarEmblem } from './AvatarEmblem';

interface ProfilePopoverProps {
  isOpen: boolean;
  profile: GuestProfile;
  muted: boolean;
  onToggleMute: () => void;
  onUpdateProfile: (patch: Partial<Omit<GuestProfile, 'id'>>) => void;
  onClose: () => void;
}

export function ProfilePopover({
  isOpen,
  profile,
  muted,
  onToggleMute,
  onUpdateProfile,
  onClose,
}: ProfilePopoverProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    const onPointerDown = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target) return;
      if (target.closest('[data-profile-trigger="true"]')) return;
      if (panelRef.current && !panelRef.current.contains(target)) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('mousedown', onPointerDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('mousedown', onPointerDown);
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !file.type.startsWith('image/')) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const size = 128;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        const minSide = Math.min(img.width, img.height);
        const sx = (img.width - minSide) / 2;
        const sy = (img.height - minSide) / 2;
        ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.82);
        onUpdateProfile({ avatarId: dataUrl });
      };
      if (typeof reader.result === 'string') {
        img.src = reader.result;
      }
    };
    reader.readAsDataURL(file);
  };

  return (
    <div
      ref={panelRef}
      role="dialog"
      aria-label="Edit player profile"
      className="absolute right-0 top-full mt-2.5 w-[336px] max-w-[calc(100vw-24px)] rounded-lg voxel-panel text-[#F4ECE6] p-4 z-50 animate-popover-enter"
    >
      <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#3E3061]">
        <div className="flex items-center gap-2.5 min-w-0">
          <div
            className="w-10 h-10 rounded-md p-0.5 border-2 shrink-0"
            style={{ borderColor: profile.color, backgroundColor: '#141022' }}
          >
            <AvatarEmblem avatarId={profile.avatarId} color={profile.color} />
          </div>
          <div className="min-w-0">
            <div className="text-sm font-bold text-[#F6EFE9] truncate">{profile.name || 'Guest'}</div>
            <div className="text-[11px] text-[#BFB2D1]">Guest profile</div>
          </div>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Close profile editor"
          className="w-9 h-9 rounded-md flex items-center justify-center text-[#BFB2D1] hover:text-white hover:bg-[#322652] transition-colors"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="mt-3.5 space-y-3.5">
        <div>
          <label htmlFor="popover-nickname" className="block text-xs font-semibold text-[#D7CBE6] mb-1">
            Nickname
          </label>
          <input
            id="popover-nickname"
            type="text"
            value={profile.name}
            maxLength={18}
            onChange={(e) => onUpdateProfile({ name: e.target.value })}
            placeholder="Enter nickname"
            className="w-full min-h-[40px] px-3 py-2 rounded-md voxel-well text-sm font-medium text-[#F6EFE9] placeholder:text-[#7E7096] focus:outline-none focus:border-[#4BB8B2] focus-visible:ring-2 focus-visible:ring-[#4BB8B2]/30"
          />
        </div>

        <div>
          <div className="flex items-center justify-between gap-2 mb-1.5">
            <span className="text-xs font-semibold text-[#D7CBE6]">Profile Picture</span>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#F2B84B] hover:text-[#FFE078] transition-colors whitespace-nowrap"
            >
              <Upload className="w-3 h-3" />
              <span>{profile.avatarId.startsWith('data:image/') ? 'Change photo' : 'Upload photo'}</span>
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={handlePhotoUpload}
              className="hidden"
              aria-label="Upload custom profile picture"
            />
          </div>
          <div className="grid grid-cols-6 gap-1.5">
            {AVATAR_OPTIONS.map((av) => {
              const active = profile.avatarId === av.id;
              return (
                <button
                  key={av.id}
                  type="button"
                  onClick={() => onUpdateProfile({ avatarId: av.id })}
                  title={av.label}
                  aria-label={`Select ${av.label} pixel avatar`}
                  className={`w-11 h-11 rounded-md p-0.5 border-2 transition-all active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4BB8B2] ${
                    active ? 'scale-105 shadow-sm' : 'opacity-80 hover:opacity-100'
                  }`}
                  style={{ borderColor: active ? profile.color : '#3E3061' }}
                >
                  <AvatarEmblem avatarId={av.id} color={profile.color} alt={av.label} />
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <span className="block text-xs font-semibold text-[#D7CBE6] mb-1">Ring Color</span>
          <div className="flex flex-wrap gap-1">
            {AVATAR_COLORS.map((hex) => {
              const selected = profile.color === hex;
              return (
                <button
                  key={hex}
                  type="button"
                  onClick={() => onUpdateProfile({ color: hex })}
                  aria-label={`Select ring color ${hex}`}
                  className="w-9 h-9 rounded-md flex items-center justify-center hover:bg-[#322652] active:scale-90 transition-all"
                >
                  <span
                    className={`w-6 h-6 rounded-sm transition-transform ${
                      selected ? 'ring-2 ring-white scale-110' : 'opacity-85'
                    }`}
                    style={{ backgroundColor: hex }}
                  />
                </button>
              );
            })}
          </div>
        </div>

        <div className="pt-2.5 border-t border-[#3E3061] flex items-center justify-between">
          <span className="text-xs font-semibold text-[#D7CBE6]">Sound Effects</span>
          <button
            type="button"
            onClick={onToggleMute}
            className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md voxel-well hover:border-[#4BB8B2] text-xs font-semibold text-[#F4ECE6] transition-colors whitespace-nowrap"
          >
            {muted ? (
              <VolumeX className="w-3.5 h-3.5 text-[#9A8DB0]" />
            ) : (
              <Volume2 className="w-3.5 h-3.5 text-[#4BB8B2]" />
            )}
            <span>{muted ? 'Muted' : 'Audio On'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
