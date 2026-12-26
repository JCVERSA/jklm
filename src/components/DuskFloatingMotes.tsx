const MOTES = [
  { left: '6%', top: '12%', size: 4, color: '#FFE28A', variant: 'a', delay: '0s' },
  { left: '14%', top: '58%', size: 3, color: '#E8A4B4', variant: 'b', delay: '1.1s' },
  { left: '23%', top: '28%', size: 4, color: '#4BB8B2', variant: 'a', delay: '2.3s' },
  { left: '34%', top: '76%', size: 3, color: '#FFE28A', variant: 'b', delay: '0.6s' },
  { left: '46%', top: '18%', size: 4, color: '#E8A4B4', variant: 'a', delay: '3.2s' },
  { left: '54%', top: '64%', size: 3, color: '#FFE28A', variant: 'b', delay: '1.8s' },
  { left: '63%', top: '34%', size: 4, color: '#4BB8B2', variant: 'a', delay: '0.4s' },
  { left: '72%', top: '82%', size: 3, color: '#FFE28A', variant: 'b', delay: '2.7s' },
  { left: '81%', top: '22%', size: 4, color: '#E8A4B4', variant: 'a', delay: '1.4s' },
  { left: '90%', top: '52%', size: 3, color: '#FFE28A', variant: 'b', delay: '3.6s' },
  { left: '11%', top: '86%', size: 3, color: '#4BB8B2', variant: 'a', delay: '2.0s' },
  { left: '94%', top: '16%', size: 4, color: '#F2B84B', variant: 'b', delay: '0.9s' },
] as const;

export function DuskFloatingMotes() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 overflow-hidden select-none"
    >
      {MOTES.map((mote, i) => (
        <span
          key={i}
          className={`absolute block ${
            mote.variant === 'a' ? 'animate-mote-a' : 'animate-mote-b'
          }`}
          style={{
            left: mote.left,
            top: mote.top,
            width: `${mote.size}px`,
            height: `${mote.size}px`,
            backgroundColor: mote.color,
            animationDelay: mote.delay,
          }}
        />
      ))}
    </div>
  );
}
