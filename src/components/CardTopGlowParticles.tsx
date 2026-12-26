const FALLING_PARTICLES: Array<{
  left: string;
  size: number;
  color: string;
  dur: string;
  delay: string;
  driftA: string;
  driftB: string;
  landX: string;
}> = [
  { left: '6%', size: 2, color: '#4BB8B2', dur: '7.2s', delay: '-1.1s', driftA: '2px', driftB: '-1px', landX: '1px' },
  { left: '14%', size: 2, color: '#C4A4E8', dur: '6.4s', delay: '-3.8s', driftA: '-2px', driftB: '1px', landX: '0px' },
  { left: '22%', size: 3, color: '#F2B84B', dur: '8.0s', delay: '-2.2s', driftA: '1px', driftB: '-2px', landX: '-1px' },
  { left: '31%', size: 2, color: '#4BB8B2', dur: '6.8s', delay: '-5.0s', driftA: '-1px', driftB: '2px', landX: '2px' },
  { left: '39%', size: 2, color: '#FFF6C8', dur: '7.6s', delay: '-0.6s', driftA: '2px', driftB: '0px', landX: '-1px' },
  { left: '46%', size: 3, color: '#4BB8B2', dur: '6.2s', delay: '-3.1s', driftA: '-2px', driftB: '1px', landX: '0px' },
  { left: '50%', size: 3, color: '#F2B84B', dur: '5.8s', delay: '-1.7s', driftA: '1px', driftB: '-1px', landX: '0px' },
  { left: '54%', size: 2, color: '#FFF6C8', dur: '7.0s', delay: '-4.4s', driftA: '2px', driftB: '-2px', landX: '1px' },
  { left: '63%', size: 2, color: '#C4A4E8', dur: '7.8s', delay: '-2.9s', driftA: '-2px', driftB: '1px', landX: '-1px' },
  { left: '72%', size: 3, color: '#4BB8B2', dur: '6.5s', delay: '-5.5s', driftA: '2px', driftB: '1px', landX: '1px' },
  { left: '81%', size: 2, color: '#F2B84B', dur: '7.4s', delay: '-0.9s', driftA: '-1px', driftB: '-2px', landX: '-2px' },
  { left: '91%', size: 2, color: '#C4A4E8', dur: '6.9s', delay: '-4.0s', driftA: '-2px', driftB: '2px', landX: '0px' },
];

const SETTLED_PARTICLES: Array<{
  left: string;
  width: number;
  height: number;
  color: string;
  dur: string;
  delay: string;
}> = [
  { left: '4%', width: 3, height: 2, color: '#7D68A6', dur: '4.6s', delay: '-0.5s' },
  { left: '11%', width: 2, height: 2, color: '#4BB8B2', dur: '5.2s', delay: '-2.1s' },
  { left: '19%', width: 4, height: 2, color: '#8F76B8', dur: '4.8s', delay: '-1.3s' },
  { left: '27%', width: 2, height: 2, color: '#F2B84B', dur: '5.6s', delay: '-3.0s' },
  { left: '35%', width: 3, height: 2, color: '#4BB8B2', dur: '4.4s', delay: '-0.9s' },
  { left: '43%', width: 2, height: 2, color: '#FFF6C8', dur: '5.0s', delay: '-2.6s' },
  { left: '48%', width: 4, height: 2, color: '#4BB8B2', dur: '4.2s', delay: '-1.8s' },
  { left: '51%', width: 3, height: 2, color: '#F2B84B', dur: '3.9s', delay: '-0.4s' },
  { left: '56%', width: 2, height: 2, color: '#FFF6C8', dur: '5.4s', delay: '-3.3s' },
  { left: '66%', width: 3, height: 2, color: '#4BB8B2', dur: '4.7s', delay: '-1.5s' },
  { left: '75%', width: 2, height: 2, color: '#F2B84B', dur: '5.1s', delay: '-2.8s' },
  { left: '84%', width: 4, height: 2, color: '#8F76B8', dur: '4.5s', delay: '-0.7s' },
  { left: '94%', width: 2, height: 2, color: '#4BB8B2', dur: '5.3s', delay: '-2.0s' },
];

export function CardTopGlowParticles() {
  return (
    <div
      className="pointer-events-none select-none absolute inset-x-2 -top-[26px] h-[24px] z-20 overflow-visible"
      aria-hidden="true"
    >
      {/* Calm downward ambient glow veil falling from the pixel seam onto the card top */}
      <div
        className="absolute inset-x-4 top-0 h-[36px] animate-seam-ambient-glow"
        style={{
          background:
            'radial-gradient(ellipse 65% 88% at 50% 0%, rgba(126, 98, 178, 0.22) 0%, rgba(75, 184, 178, 0.10) 42%, rgba(22, 17, 36, 0) 80%)',
        }}
      />
      {/* Warm center amber kiss directly under the seam jewel */}
      <div
        className="absolute left-1/2 -translate-x-1/2 top-0 w-44 h-[28px] animate-seam-ambient-glow"
        style={{
          animationDelay: '-2.9s',
          background:
            'radial-gradient(ellipse 55% 100% at 50% 0%, rgba(242, 184, 75, 0.14) 0%, rgba(75, 184, 178, 0.08) 45%, rgba(22, 17, 36, 0) 82%)',
        }}
      />

      {/* Soft ambient sheen resting right along the top surface border of the card */}
      <div
        className="absolute inset-x-8 bottom-0 h-[2px] animate-seam-ambient-glow"
        style={{
          background:
            'linear-gradient(90deg, rgba(75,184,178,0) 0%, rgba(75,184,178,0.28) 28%, rgba(242,184,75,0.45) 50%, rgba(75,184,178,0.28) 72%, rgba(75,184,178,0) 100%)',
        }}
      />

      {/* Calm pixel particles drifting down from the seam to settle on the card surface */}
      {FALLING_PARTICLES.map((p, i) => (
        <span
          key={`fall-${i}`}
          className="absolute bottom-0 animate-particle-fall-settle"
          style={{
            left: p.left,
            width: `${p.size}px`,
            height: `${p.size}px`,
            backgroundColor: p.color,
            boxShadow: `0 0 6px ${p.color}`,
            ['--fall-dur' as string]: p.dur,
            ['--drift-a' as string]: p.driftA,
            ['--drift-b' as string]: p.driftB,
            ['--land-x' as string]: p.landX,
            animationDelay: p.delay,
          }}
        />
      ))}

      {/* Tiny pixel dust specks resting calmly on top of the card surface */}
      {SETTLED_PARTICLES.map((p, i) => (
        <span
          key={`rest-${i}`}
          className="absolute bottom-0 animate-settled-dust"
          style={{
            left: p.left,
            width: `${p.width}px`,
            height: `${p.height}px`,
            backgroundColor: p.color,
            boxShadow: `0 0 5px ${p.color}`,
            ['--twinkle-dur' as string]: p.dur,
            animationDelay: p.delay,
          }}
        />
      ))}
    </div>
  );
}
