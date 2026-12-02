// Decorative sample profile on the Login and Register pages (illustrative, not real data).
// On page load the card fades/slides in, then each skill bar fills to its value one after
// another, and each "Verified" badge pops in as its bar finishes. Plays once per mount
// (CSS animations, see "Sample profile card" in index.css); reduced-motion users see the
// finished card straight away.
const SKILLS = [
  { name: "Java", score: 80 },
  { name: "Spring Boot", score: 90 },
  { name: "SQL", score: 75 },
];

// Timeline in ms: the card enters first, then the bars start one after another.
const CARD_IN = 500;
const FIRST_BAR_AT = 450; // just before the card has fully settled
const STAGGER = 300;
const BAR_FILL = 900;
// With the ease-out curve a bar is visually full (~99%) at about 80% of its duration,
// so its badge pops in then, not at the curve's last, invisible few pixels.
const BADGE_AT = Math.round(BAR_FILL * 0.8);

function VerifiedIcon() {
  return (
    <svg viewBox="0 0 12 12" className="h-3 w-3 shrink-0" aria-hidden="true">
      <circle cx="6" cy="6" r="6" fill="#15803D" />
      <path d="M3.2 6l2 2 3.4-3.6" fill="none" stroke="#fff" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export default function SampleProfileCard() {
  return (
    <div
      data-testid="sample-profile-card"
      className="sample-card-in mt-12 rounded-xl border border-gray-200 bg-white px-8 py-6"
      style={{ animationDuration: `${CARD_IN}ms` }}
    >
      <div className="flex items-center gap-3">
        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[#EAF1FF] text-base font-semibold text-primary">
          CS
        </div>
        <div className="min-w-0">
          <p className="text-base font-semibold text-gray-900">Chethina Sri</p>
          <p className="text-xs text-gray-500">Backend Developer</p>
        </div>
        <span className="ml-auto inline-flex items-center gap-1.5 rounded-full bg-[#E8F5EE] py-1 pl-2 pr-3 text-[11px] font-semibold text-green-700">
          <VerifiedIcon />
          Verified Profile
        </span>
      </div>

      <ul className="mt-5 space-y-[18px] border-t border-gray-200 pt-6">
        {SKILLS.map((s, i) => {
          const start = FIRST_BAR_AT + i * STAGGER;
          return (
            <li key={s.name} data-skill={s.name}>
              <div className="flex items-center gap-2">
                <span className="text-[13px] font-semibold text-gray-900">{s.name}</span>
                <span
                  data-testid="skill-badge"
                  className="sample-badge-in inline-flex items-center gap-1.5 rounded-full bg-[#E8F5EE] py-0.5 pl-1.5 pr-2.5 text-[11px] font-semibold text-green-700"
                  style={{ animationDelay: `${start + BADGE_AT}ms` }} // as its bar (visibly) completes
                >
                  <VerifiedIcon />
                  Verified
                </span>
                <span className="ml-auto text-[13px] font-semibold text-gray-900">{s.score}%</span>
              </div>
              <div className="mt-1.5 h-1.5 rounded-full bg-gray-200">
                <div
                  data-testid="skill-bar"
                  className="sample-bar-fill h-1.5 rounded-full bg-primary"
                  style={{ width: `${s.score}%`, animationDelay: `${start}ms`, animationDuration: `${BAR_FILL}ms` }}
                />
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
