import { useRef, useState } from 'react';
import { Calculator, ChartNoAxesCombined, FileText, Info, LockKeyhole, RefreshCw, UsersRound, ChevronRight } from 'lucide-react';
import './sacred-login.css';
import churchLogo from './assets/junae-church-ci-transparent.png';

type Props = {
  error: string; busy: boolean; local: boolean;
  identities: {identity: string; label: string; role: string}[];
  onLocalLogin: (identity: string) => Promise<void>;
  onOtherLogin: () => Promise<void>;
};
function SacredBackdrop() {
  return <div className="sacred-backdrop" aria-hidden="true">
    <svg className="sacred-curves" viewBox="0 0 1440 900" preserveAspectRatio="xMidYMid slice"><defs>
      <linearGradient id="sacred-gold"><stop stopColor="#f5d78e"/><stop offset=".4" stopColor="#c7ab77" stopOpacity=".6"/><stop offset="1" stopColor="#c7ab77" stopOpacity="0"/></linearGradient>
      <linearGradient id="sacred-ribbon" x2=".8" y2="1"><stop stopColor="#c7ab77" stopOpacity=".15"/><stop offset="1" stopColor="#d6e4fa" stopOpacity=".02"/></linearGradient>
      <linearGradient id="sacred-edge-gold" gradientUnits="userSpaceOnUse" x1="0" y1="710" x2="700" y2="0"><stop stopColor="#ffe7a3"/><stop offset=".38" stopColor="#fff3ce"/><stop offset=".7" stopColor="#e5bc71"/><stop offset="1" stopColor="#b9975e" stopOpacity=".3"/></linearGradient>
      <filter id="sacred-edge-bloom" x="-60%" y="-30%" width="220%" height="160%"><feGaussianBlur stdDeviation="5"/></filter>
      <path id="sacred-left-edge" d="M800-80C450 10 100 170 12 390C-30 525-25 635 6 710"/>
      <filter id="sacred-glow"><feGaussianBlur stdDeviation="5"/></filter>
    </defs>
    <path d="M-90 750C-120 350 50 190 320 150C500 110 510-100 850-90L940-50C570-20 560 160 330 200C80 260-30 410-50 760Z" fill="url(#sacred-ribbon)"/>
    <g fill="none" stroke="url(#sacred-edge-gold)">
      <use href="#sacred-left-edge" strokeWidth="11" opacity=".38" filter="url(#sacred-edge-bloom)"/>
      <use href="#sacred-left-edge" strokeWidth="4" opacity=".22"/>
      <use href="#sacred-left-edge" strokeWidth="1.7"/>
    </g>
    <path d="M160 910C620 720 650 735 1000 840S1390 920 1530 830" fill="none" stroke="url(#sacred-gold)" strokeWidth="1.5"/>
    <path d="M-80 710C240 720 340 850 800 860S1160 890 1490 950L1500 1050H-80Z" fill="url(#sacred-ribbon)"/>
    <path d="M-80 710C240 720 340 850 800 860S1160 890 1490 950" fill="none" stroke="url(#sacred-gold)" strokeWidth="9" opacity=".5" filter="url(#sacred-edge-bloom)"/>
    <path d="M-80 710C240 720 340 850 800 860S1160 890 1490 950" fill="none" stroke="url(#sacred-gold)" strokeWidth="2"/>
    <path d="M-50 715Q95 720 210 767" fill="none" stroke="#ffe2a0" strokeWidth="5" filter="url(#sacred-glow)"/>
    </svg>
    <svg className="sacred-windows" viewBox="0 0 240 450"><defs>
      <linearGradient id="sacred-light" x1="0" y1="0" x2="1" y2="0"><stop stopColor="#e5efff" stopOpacity=".8"/><stop offset=".5" stopColor="#b3c5e0" stopOpacity=".6"/><stop offset="1" stopColor="#7892b7" stopOpacity=".12"/></linearGradient>
      <radialGradient id="sacred-window-light" cx=".28" cy=".62" r=".7"><stop stopColor="#f1f5ff" stopOpacity=".72"/><stop offset="1" stopColor="#96b0d6" stopOpacity="0"/></radialGradient>
    </defs><path d="M8 445V135Q8 55 58 8Q108 55 108 135V445Z" fill="url(#sacred-light)" stroke="#c7ab77" strokeOpacity=".65"/>
    <path d="M8 445V135Q8 55 58 8Q108 55 108 135V445Z" fill="url(#sacred-window-light)"/>
    <path d="M130 445V190Q130 120 172 80Q214 120 214 190V445Z" fill="url(#sacred-light)" opacity=".22" stroke="#c7ab77" strokeOpacity=".5"/>
    <path d="M58 10V445M8 175L108 195M130 230L214 250M172 85V445" stroke="#10243c" strokeWidth="6"/></svg>
  </div>;
}
export function SacredLogin({error,busy,local,identities,onLocalLogin,onOtherLogin}:Props) {
  const [redirecting,setRedirecting]=useState(false);
  const clicked=useRef(false), locked=busy||redirecting;
  // Keep the existing server endpoint and full-page OIDC redirect.
  function login(){if(clicked.current||busy)return;clicked.current=true;setRedirecting(true);window.location.assign('/api/auth/login');}
  return <div className="sacred-login"><SacredBackdrop/>
    <div className="sacred-logo"><img src={churchLogo} alt="대한예수교 장로회 주내교회"/><img className="sacred-logo-lettering" src={churchLogo} alt="" aria-hidden="true"/></div>
    <div className="sacred-layout"><section className="sacred-brand" aria-labelledby="sacred-slogan">
      <div className="sacred-cross" aria-hidden="true"/>
      <p className="sacred-wordmark">JUNAE CHURCH FINANCE</p>
      <h1 id="sacred-slogan">신실한 섬김,<br/><span>투명한 재정.</span></h1>
      <p className="sacred-description">교회의 소중한 재정을 정직하게 기록합니다.</p>
      <div className="sacred-features"><div><Calculator/><span>수입·지출 관리</span></div><div><ChartNoAxesCombined/><span>회계장부 조회</span></div><div><FileText/><span>인쇄·엑셀 출력</span></div></div>
    </section><section className="sacred-card" aria-labelledby="sacred-title">
      <p className="sacred-welcome"><span>환영합니다</span></p>
      <h2 id="sacred-title">주내교회 회계관리</h2>
      <p className="sacred-thanks">오늘도 귀한 섬김에 감사드립니다.</p>
      {error&&<p role="alert" className="sacred-error">{error}</p>}
      {new URLSearchParams(location.search).has('error')&&<p role="alert" className="sacred-error">로그인을 완료하지 못했습니다. 다시 시도해 주세요.</p>}
      <div className="sacred-buttons" aria-busy={locked}>
        <button className="sacred-primary" disabled={locked} onClick={login}>{redirecting?<RefreshCw className="spin"/>:<LockKeyhole/>}{redirecting?'로그인 화면으로 이동 중…':'로그인'}</button>
        {!local&&<button className="sacred-secondary" disabled={locked} onClick={()=>void onOtherLogin()}><UsersRound/>{busy?'계정 전환 중…':'다른 계정으로 로그인'}</button>}
      </div>
      <p className="sacred-help"><Info size={17}/><span>계정 및 사용 문의는 관리자에게 연락해 주세요.</span></p>
      {local&&<details className="sacred-local"><summary>로컬 개발 검수</summary><p>운영 로그인과 별개인 로컬 검수용 계정입니다.</p>{identities.map(item=><button key={item.identity} disabled={locked} onClick={()=>void onLocalLogin(item.identity)}>{item.label} · {item.role==='ADMIN'?'관리자':'담당자'}<ChevronRight size={16}/></button>)}</details>}
    </section></div>
  </div>;
}
