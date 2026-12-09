import { SpeciesId } from '../game/types';

export function BotanicalTitleCrest({ className = '' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 180 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      {/* Fine botanical rule & central lotus/sunburst emblem */}
      <line x1="12" y1="34" x2="66" y2="34" stroke="#8fb98a" strokeOpacity="0.45" strokeWidth="1" />
      <line x1="114" y1="34" x2="168" y2="34" stroke="#8fb98a" strokeOpacity="0.45" strokeWidth="1" />
      <circle cx="12" cy="34" r="2" fill="#facc15" fillOpacity="0.7" />
      <circle cx="168" cy="34" r="2" fill="#facc15" fillOpacity="0.7" />

      {/* Center stylized blossom petals */}
      <path
        d="M90 10C94 19 95 27 90 36C85 27 86 19 90 10Z"
        fill="#facc15"
        fillOpacity="0.9"
        stroke="#0a0e0a"
        strokeWidth="1.2"
      />
      <path
        d="M90 36C98 28 106 23 112 24C108 32 100 37 90 36Z"
        fill="#f472b6"
        fillOpacity="0.88"
        stroke="#0a0e0a"
        strokeWidth="1.2"
      />
      <path
        d="M90 36C82 28 74 23 68 24C72 32 80 37 90 36Z"
        fill="#f472b6"
        fillOpacity="0.88"
        stroke="#0a0e0a"
        strokeWidth="1.2"
      />
      <path
        d="M90 36C97 38 105 43 108 48C100 48 94 43 90 36Z"
        fill="#4ade80"
        fillOpacity="0.85"
      />
      <path
        d="M90 36C83 38 75 43 72 48C80 48 86 43 90 36Z"
        fill="#4ade80"
        fillOpacity="0.85"
      />
      <line x1="90" y1="36" x2="90" y2="54" stroke="#4ade80" strokeWidth="1.6" strokeLinecap="round" />
      <circle cx="90" cy="34" r="3.2" fill="#fef08a" stroke="#0a0e0a" strokeWidth="1.2" />
    </svg>
  );
}

export function SpeciesFlowerIcon({
  species,
  className = 'w-5 h-5',
}: {
  species: SpeciesId;
  className?: string;
}) {
  switch (species) {
    case 'sunflower':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path d="M12 15V22" stroke="#4ade80" strokeWidth="2" strokeLinecap="round" />
          <path d="M12 19L16 17" stroke="#4ade80" strokeWidth="1.6" strokeLinecap="round" />
          <g stroke="#080a08" strokeWidth="0.8">
            <ellipse cx="12" cy="4.2" rx="2" ry="3.2" fill="#facc15" />
            <ellipse cx="12" cy="14.8" rx="2" ry="3.2" fill="#facc15" />
            <ellipse cx="6.7" cy="9.5" rx="3.2" ry="2" fill="#facc15" />
            <ellipse cx="17.3" cy="9.5" rx="3.2" ry="2" fill="#facc15" />
            <ellipse cx="8.2" cy="5.7" rx="2" ry="3" transform="rotate(-45 8.2 5.7)" fill="#fde047" />
            <ellipse cx="15.8" cy="13.3" rx="2" ry="3" transform="rotate(-45 15.8 13.3)" fill="#fde047" />
            <ellipse cx="15.8" cy="5.7" rx="2" ry="3" transform="rotate(45 15.8 5.7)" fill="#fde047" />
            <ellipse cx="8.2" cy="13.3" rx="2" ry="3" transform="rotate(45 8.2 13.3)" fill="#fde047" />
          </g>
          <circle cx="12" cy="9.5" r="3.4" fill="#78350f" stroke="#080a08" strokeWidth="1.1" />
          <circle cx="11.2" cy="8.7" r="1" fill="#d97706" />
        </svg>
      );

    case 'poppy':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path d="M12 14V22" stroke="#4ade80" strokeWidth="2" strokeLinecap="round" />
          <circle cx="8.6" cy="9.2" r="4.4" fill="#e11d48" stroke="#080a08" strokeWidth="1" />
          <circle cx="15.4" cy="9.2" r="4.4" fill="#f43f5e" stroke="#080a08" strokeWidth="1" />
          <circle cx="12" cy="6.8" r="4.4" fill="#fb7185" stroke="#080a08" strokeWidth="1" />
          <circle cx="12" cy="10.4" r="2.6" fill="#2e0b1f" stroke="#fda4af" strokeWidth="0.9" />
          <circle cx="12" cy="10.4" r="0.9" fill="#fef08a" />
        </svg>
      );

    case 'delphinium':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path d="M12 5V22" stroke="#4ade80" strokeWidth="1.8" strokeLinecap="round" />
          <circle cx="12" cy="5.2" r="2.2" fill="#a5b4fc" stroke="#080a08" strokeWidth="0.9" />
          <circle cx="9.2" cy="9.2" r="2.5" fill="#6366f1" stroke="#080a08" strokeWidth="0.9" />
          <circle cx="14.8" cy="9.6" r="2.5" fill="#818cf8" stroke="#080a08" strokeWidth="0.9" />
          <circle cx="9.5" cy="14" r="2.7" fill="#4f46e5" stroke="#080a08" strokeWidth="0.9" />
          <circle cx="14.5" cy="14.4" r="2.7" fill="#6366f1" stroke="#080a08" strokeWidth="0.9" />
          <circle cx="12" cy="11.8" r="1.4" fill="#e0e7ff" />
        </svg>
      );

    case 'lotus':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <ellipse cx="12" cy="18.2" rx="8.5" ry="2.6" fill="#15803d" stroke="#080a08" strokeWidth="1" />
          <path d="M12 5C14.8 9.2 15 13.6 12 17C9 13.6 9.2 9.2 12 5Z" fill="#fbcfe8" stroke="#080a08" strokeWidth="1" />
          <path d="M12 17C16.2 14.5 18.8 11 19 8.8C15.8 9.6 13.4 12.6 12 17Z" fill="#f472b6" stroke="#080a08" strokeWidth="1" />
          <path d="M12 17C7.8 14.5 5.2 11 5 8.8C8.2 9.6 10.6 12.6 12 17Z" fill="#f472b6" stroke="#080a08" strokeWidth="1" />
          <circle cx="12" cy="14.5" r="2" fill="#67e8f9" />
        </svg>
      );

    case 'marigold':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path d="M12 15V22" stroke="#4ade80" strokeWidth="2" strokeLinecap="round" />
          <circle cx="12" cy="9.5" r="6" fill="#ea580c" stroke="#080a08" strokeWidth="1" />
          <circle cx="9.6" cy="8.2" r="2.6" fill="#fb923c" />
          <circle cx="14.4" cy="8.2" r="2.6" fill="#fb923c" />
          <circle cx="12" cy="11.5" r="2.6" fill="#f97316" />
          <circle cx="12" cy="8.8" r="2.5" fill="#fde047" />
        </svg>
      );

    case 'orchid':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path d="M12 14V22" stroke="#34d399" strokeWidth="1.8" strokeLinecap="round" />
          <path d="M12 3L14.4 9.2L12 11.5L9.6 9.2L12 3Z" fill="#99f6e4" stroke="#080a08" strokeWidth="0.9" />
          <path d="M4.2 9.2L10.5 9.4L12 12L7.4 13.6L4.2 9.2Z" fill="#5eead4" stroke="#080a08" strokeWidth="0.9" />
          <path d="M19.8 9.2L13.5 9.4L12 12L16.6 13.6L19.8 9.2Z" fill="#5eead4" stroke="#080a08" strokeWidth="0.9" />
          <path d="M8.5 16.5L12 12L15.5 16.5L12 15.2L8.5 16.5Z" fill="#2dd4bf" stroke="#080a08" strokeWidth="0.9" />
          <circle cx="12" cy="11" r="2" fill="#fef08a" stroke="#080a08" strokeWidth="0.8" />
        </svg>
      );
  }
}

export function SunMoonIcon({ isNight }: { isNight: boolean }) {
  return isNight ? (
    <svg viewBox="0 0 24 24" fill="none" className="w-4 h-4" aria-hidden="true">
      <path
        d="M19.5 14.2A7.5 7.5 0 0 1 9.8 4.5a7.5 7.5 0 1 0 9.7 9.7Z"
        fill="#bae6fd"
        stroke="#080a08"
        strokeWidth="1"
      />
    </svg>
  ) : (
    <svg viewBox="0 0 24 24" fill="none" className="w-4 h-4" aria-hidden="true">
      <circle cx="12" cy="12" r="4.5" fill="#fde047" stroke="#080a08" strokeWidth="0.9" />
      <g stroke="#fde047" strokeWidth="1.8" strokeLinecap="round">
        <line x1="12" y1="2.5" x2="12" y2="5" />
        <line x1="12" y1="19" x2="12" y2="21.5" />
        <line x1="2.5" y1="12" x2="5" y2="12" />
        <line x1="19" y1="12" x2="21.5" y2="12" />
        <line x1="5.3" y1="5.3" x2="7.1" y2="7.1" />
        <line x1="16.9" y1="16.9" x2="18.7" y2="18.7" />
        <line x1="18.7" y1="5.3" x2="16.9" y2="7.1" />
        <line x1="7.1" y1="16.9" x2="5.3" y2="18.7" />
      </g>
    </svg>
  );
}

export function AudioIcon({ muted }: { muted: boolean }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className="w-4 h-4" aria-hidden="true">
      <path
        d="M5 9.5H8.8L13.5 5.5V18.5L8.8 14.5H5V9.5Z"
        fill="#d9ebd5"
        stroke="#080a08"
        strokeWidth="0.9"
      />
      {muted ? (
        <path d="M16.5 9.5L21 14M21 9.5L16.5 14" stroke="#f87171" strokeWidth="2" strokeLinecap="round" />
      ) : (
        <>
          <path d="M16.2 9.2C17.4 10.6 17.4 13.4 16.2 14.8" stroke="#86efac" strokeWidth="1.8" strokeLinecap="round" />
          <path d="M18.8 6.8C21.1 9.6 21.1 14.4 18.8 17.2" stroke="#86efac" strokeWidth="1.6" strokeLinecap="round" />
        </>
      )}
    </svg>
  );
}

export function PauseIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" className="w-4 h-4" aria-hidden="true">
      <rect x="6.5" y="5" width="3.8" height="14" rx="1" fill="#e8efe6" />
      <rect x="13.7" y="5" width="3.8" height="14" rx="1" fill="#e8efe6" />
    </svg>
  );
}

export function GuideBookIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" className="w-4 h-4" aria-hidden="true">
      <path
        d="M4.5 5.5C6.8 4.8 9.6 5.2 12 6.8C14.4 5.2 17.2 4.8 19.5 5.5V18.2C17.2 17.5 14.4 17.9 12 19.5C9.6 17.9 6.8 17.5 4.5 18.2V5.5Z"
        stroke="#d9ebd5"
        strokeWidth="1.7"
        strokeLinejoin="round"
      />
      <line x1="12" y1="6.8" x2="12" y2="19.5" stroke="#86efac" strokeWidth="1.5" />
    </svg>
  );
}

export function MapToggleIcon({ active }: { active: boolean }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className="w-4 h-4" aria-hidden="true">
      <path
        d="M4 6.5L9.5 4.5L14.5 6.8L20 4.8V17.5L14.5 19.5L9.5 17.2L4 19.2V6.5Z"
        stroke={active ? '#a3e635' : '#d9ebd5'}
        strokeWidth="1.7"
        strokeLinejoin="round"
      />
      <line x1="9.5" y1="4.5" x2="9.5" y2="17.2" stroke={active ? '#a3e635' : '#9ab596'} strokeWidth="1.3" />
      <line x1="14.5" y1="6.8" x2="14.5" y2="19.5" stroke={active ? '#a3e635' : '#9ab596'} strokeWidth="1.3" />
    </svg>
  );
}

export function CameraIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" className="w-4 h-4" aria-hidden="true">
      <path
        d="M3.5 8.5C3.5 7.7 4.2 7 5 7H7.2L8.6 5.2C8.8 4.9 9.1 4.8 9.4 4.8H14.6C14.9 4.8 15.2 4.9 15.4 5.2L16.8 7H19C19.8 7 20.5 7.7 20.5 8.5V17.5C20.5 18.3 19.8 19 19 19H5C4.2 19 3.5 18.3 3.5 17.5V8.5Z"
        stroke="#d9ebd5"
        strokeWidth="1.7"
        strokeLinejoin="round"
      />
      <circle cx="12" cy="13" r="3.4" stroke="#86efac" strokeWidth="1.7" />
      <circle cx="17.6" cy="9.6" r="0.9" fill="#facc15" />
    </svg>
  );
}
