// Анатомиялық жүрек (өзгермейтін бөлігі). level — толу деңгейі 0..1
export function HeartDefs({ level, done }: { level: number; done: Record<string, boolean> }) {
  const art = (k: string) => (done[k] ? 'art done' : 'art')
  return (
    <>
      <defs>
    <radialGradient id="hz-gm" cx=".45" cy=".42" r=".7"><stop offset="0" stopColor="#e8506a"/><stop offset=".6" stopColor="#b8143a"/><stop offset="1" stopColor="#760a21"/></radialGradient>
    <linearGradient id="hz-gv" x1="0" x2="1"><stop offset="0" stopColor="#5b82e6"/><stop offset="1" stopColor="#2d4aa6"/></linearGradient>
    <linearGradient id="hz-ga" x1="0" x2="1"><stop offset="0" stopColor="#e5465c"/><stop offset="1" stopColor="#b01d37"/></linearGradient>
    <clipPath id="hz-lvl"><rect x="0" y={478 - level * 292} width="480" height="330" /></clipPath>
    <filter id="hz-glow" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="2.4" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
  </defs>
  <g fill="none" strokeLinecap="round">
    <path d="M280,160 C258,150 228,146 196,150" stroke="url(#hz-gv)" strokeWidth="24"/>
    <path d="M168,10 C166,80 164,140 166,205" stroke="url(#hz-gv)" strokeWidth="30"/>
    <path d="M142,330 C140,365 140,400 143,440" stroke="url(#hz-gv)" strokeWidth="28"/>
    <path d="M250,84 C246,60 242,38 240,14" stroke="url(#hz-ga)" strokeWidth="14"/>
    <path d="M282,70 C284,50 285,30 286,12" stroke="url(#hz-ga)" strokeWidth="14"/>
    <path d="M314,76 C322,56 330,36 336,14" stroke="url(#hz-ga)" strokeWidth="14"/>
    <path d="M232,210 C224,150 224,108 246,86 C272,62 316,66 332,92 C343,110 346,142 346,220" stroke="url(#hz-ga)" strokeWidth="36" strokeLinecap="butt"/>
    <path d="M226,200 C219,150 220,112 242,90 C268,66 310,70 326,94" stroke="#ff9aa6" strokeOpacity=".35" strokeWidth="6"/>
    <path d="M372,226 C394,220 412,216 434,212" stroke="#e2566c" strokeWidth="13"/>
    <path d="M376,250 C398,252 414,256 436,262" stroke="#e2566c" strokeWidth="13"/>
  </g>
  <path className="mbase" d="M160,190 C122,200 104,250 110,305 C116,365 170,425 265,468 C284,477 302,478 310,467 C352,412 386,345 384,275 C382,232 368,210 346,202 C308,190 266,196 228,192 C202,189 180,185 160,190 Z"/>
  <path className="mbase" d="M162,188 C124,190 100,235 104,288 C108,330 132,350 160,343 C182,330 188,275 182,226 C179,204 174,190 162,188 Z"/>
  <path className="mbase" d="M340,200 C368,193 392,215 386,245 C380,268 357,270 343,256 C332,242 328,214 340,200 Z"/>
  <g clipPath="url(#hz-lvl)" fill="url(#hz-gm)">
    <path d="M160,190 C122,200 104,250 110,305 C116,365 170,425 265,468 C284,477 302,478 310,467 C352,412 386,345 384,275 C382,232 368,210 346,202 C308,190 266,196 228,192 C202,189 180,185 160,190 Z"/>
    <path d="M162,188 C124,190 100,235 104,288 C108,330 132,350 160,343 C182,330 188,275 182,226 C179,204 174,190 162,188 Z"/>
    <path d="M340,200 C368,193 392,215 386,245 C380,268 357,270 343,256 C332,242 328,214 340,200 Z"/>
  </g>
  <path className="outl" d="M160,190 C122,200 104,250 110,305 C116,365 170,425 265,468 C284,477 302,478 310,467 C352,412 386,345 384,275 C382,232 368,210 346,202 C308,190 266,196 228,192 C202,189 180,185 160,190 Z"/>
  <path className="lobe" d="M162,188 C124,190 100,235 104,288 C108,330 132,350 160,343 C182,330 188,275 182,226 C179,204 174,190 162,188 Z"/>
  <path className="lobe" d="M340,200 C368,193 392,215 386,245 C380,268 357,270 343,256 C332,242 328,214 340,200 Z"/>
  <path className="lobe" d="M170,192 C186,178 210,184 214,200 C212,214 192,218 178,210 Z"/>
  <g>
    <path className="fat" d="M228,200 C236,204 244,208 250,212 C254,238 257,255 260,272 C268,330 282,400 304,466"/>
    <path className="fat" d="M250,212 C290,210 330,222 346,252 C354,268 357,282 358,296"/>
    <path className="fat" d="M228,200 C200,225 186,285 193,340 C200,385 228,425 262,452"/>
    <path className={art('latif')} d="M228,200 C236,204 244,208 250,212 C254,238 257,255 260,272"/>
    <path className={art('salawat')} d="M260,272 C268,330 282,400 304,466"/>
    <path className={art('istighfar')} d="M250,212 C290,210 330,222 346,252 C354,268 357,282 358,296"/>
    <path className={art('yunus')} d="M228,200 C200,225 186,285 193,340 C200,385 228,425 262,452"/>
  </g>
  <path d="M262,252 C258,210 262,180 280,160 C300,142 330,138 360,140 C380,141 404,146 428,152" fill="none" stroke="url(#hz-gv)" strokeWidth="28" strokeLinecap="round"/>
  <path className="flow" d="M168,10 L166,200 C150,225 140,245 140,268 C146,300 190,322 228,330 C252,318 262,290 262,252 C260,205 268,178 290,158 C318,140 348,139 376,142 C404,146 430,175 434,212 C426,232 396,234 362,232 C352,275 334,318 322,360 C300,300 262,240 232,210 C224,150 232,100 290,66 C330,68 346,120 346,200"/>
    </>
  )
}

export function HeartLabels() {
  return (
    <>
      <text className="lbl" x="280" y="277">Я Латиф</text>
  <text className="lbl" x="272" y="432" textAnchor="end">Салауат</text>
  <text className="lbl" x="307" y="197" textAnchor="middle">Истиғфар</text>
  <text className="lbl" x="194" y="251" textAnchor="middle">Юнус</text>
    </>
  )
}
