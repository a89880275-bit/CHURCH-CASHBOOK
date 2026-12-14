import { useRef, useState } from 'react';
import { Calculator, ChartNoAxesCombined, FileText, Info, LockKeyhole, RefreshCw, UsersRound, ChevronRight } from 'lucide-react';
import './sacred-login.css';
import churchLogo from './assets/junae-church-ci-transparent.png';
import desktopBackground from './assets/login/login-bg-desktop.webp';
import mobileBackground from './assets/login/login-bg-mobile.webp';
import cardSurface from './assets/login/login-card.png';
import crossArtwork from './assets/login/login-cross.png';

type Props = {
  error: string; busy: boolean; local: boolean;
  identities: {identity: string; label: string; role: string}[];
  onLocalLogin: (identity: string) => Promise<void>;
  onOtherLogin: () => Promise<void>;
};
function SacredBackdrop() {
  return <picture className="sacred-backdrop" aria-hidden="true"><source media="(max-width:850px)" srcSet={mobileBackground}/><img src={desktopBackground} alt=""/></picture>;
}
export function SacredLogin({error,busy,local,identities,onLocalLogin,onOtherLogin}:Props) {
  const [redirecting,setRedirecting]=useState(false);
  const clicked=useRef(false), locked=busy||redirecting;
  // Keep the existing server endpoint and full-page OIDC redirect.
  function login(){if(clicked.current||busy)return;clicked.current=true;setRedirecting(true);window.location.assign('/api/auth/login');}
  return <div className="sacred-login"><SacredBackdrop/>
    <div className="sacred-logo"><img src={churchLogo} alt="대한예수교 장로회 주내교회"/><img className="sacred-logo-lettering" src={churchLogo} alt="" aria-hidden="true"/></div>
    <div className="sacred-layout"><section className="sacred-brand" aria-labelledby="sacred-slogan">
      <div className="sacred-cross" aria-hidden="true"><img src={crossArtwork} alt=""/></div>
      <p className="sacred-wordmark">JUNAE CHURCH FINANCE</p>
      <h1 id="sacred-slogan">신실한 섬김,<br/><span>투명한 재정.</span></h1>
      <p className="sacred-description">교회의 소중한 재정을 정직하게 기록합니다.</p>
      <div className="sacred-features"><div><Calculator/><span>수입·지출 관리</span></div><div><ChartNoAxesCombined/><span>회계장부 조회</span></div><div><FileText/><span>인쇄·엑셀 출력</span></div></div>
    </section><section className="sacred-card" aria-labelledby="sacred-title"><img className="sacred-card-surface" src={cardSurface} alt="" aria-hidden="true"/>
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
