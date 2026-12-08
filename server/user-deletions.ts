import {randomUUID,createHash} from 'node:crypto';
import {z} from 'zod';
import {ApiError,type Repository} from './store';
import {type Control,type User,userDeletionSchema} from './schema';
import {requireAdmin} from './policy';
import {configuredDeletion,type DeletionProvider} from './user-deletion-provider';
type Operation=z.infer<typeof userDeletionSchema>;
const json=(data:unknown,status=200)=>Response.json({success:true,data},{status});
const inputSchema=z.object({requestId:z.uuid(),targetId:z.uuid(),targetKind:z.enum(['USER','INVITATION']),reason:z.string().trim().min(2).max(500),confirmed:z.literal(true)}).strict();
const mask=(s:string)=>s.replace(/^(.).*(@.*)$/,'$1***$2');
const hash=(s:string)=>createHash('sha256').update(s).digest('hex');
export function deletionTarget(state:Control,targetKind:'USER'|'INVITATION',targetId:string){const invitation=(state.invitations??[]).find(i=>targetKind==='INVITATION'?i.id===targetId:i.userId===targetId);const user=targetKind==='USER'?state.users.find(u=>u.id===targetId):undefined;return{user,invitation,exists:!!(user||(targetKind==='INVITATION'&&invitation)),subject:user?.subject??invitation?.subject,displayName:user?.displayName??invitation?.displayName??'',email:invitation?.email??'',departmentIds:[...new Set([...state.assignments.filter(a=>a.userId===targetId).map(a=>a.departmentId),...(invitation?[invitation.departmentId]:[])])]};}
export async function deletionEligibility(state:Control,repo:Repository,actorId:string,kind:'USER'|'INVITATION',id:string){
 const t=deletionTarget(state,kind,id),reasons:string[]=[],history:string[]=[];
 if(!t.exists)reasons.push('대상을 찾을 수 없습니다.');
 if(t.user?.id===actorId)reasons.push('현재 로그인한 관리자 본인은 삭제할 수 없습니다.');
 if(t.user?.role==='ADMIN'&&!state.users.some(u=>u.id!==id&&u.role==='ADMIN'&&u.status==='ACTIVE'))reasons.push('마지막 관리자 계정은 삭제할 수 없습니다.');
 if(state.audit.some(a=>a.actorUserId===id))history.push('감사기록에 보존할 업무 처리 이력이 있습니다.');
 if(state.assignments.some(a=>a.assignedBy===id)||state.accounts.some(a=>a.importedBy===id)||(state.accountImports??[]).some(a=>a.actorUserId===id)||(state.standardAccounts??[]).some(a=>a.createdBy===id||a.updatedBy===id)||state.accountTemplate?.updatedBy===id||(state.invitations??[]).some(i=>i.createdBy===id)||(state.userDeletions??[]).some(d=>d.requestedBy===id))history.push('관리·배정·초대 등 보존할 작성자 참조가 있습니다.');
 if(state.openingBalances.some(b=>b.createdBy===id||b.updatedBy===id))history.push('기초잔액 등록·수정 이력이 있습니다.');
 if([...state.closings,...(state.annualClosings??[])].some(c=>c.updatedBy===id))history.push('마감·해제 이력이 있습니다.');
 if(kind==='USER'){
  if(state.transactionRefs.length&&!repo.readTransaction)throw new ApiError(503,'HISTORY_NOT_VERIFIED','거래 이력을 검증할 수 없습니다.');
  for(const ref of state.transactionRefs){const tx=await repo.readTransaction!(ref);if([tx.createdBy,tx.updatedBy,tx.deletedBy].includes(id)){history.push('수입·지출 등록·수정·삭제 이력이 있습니다.');break;}}
 }
 if(t.subject&&!t.subject.startsWith('auth0|')&&!t.subject.startsWith('local:'))reasons.push('지원되지 않는 인증 계정입니다. 별도 본인 확인이 필요합니다.');
 if(t.invitation&&['CREATING','MAIL_REQUESTING'].includes(t.invitation.status))reasons.push('초대 생성·메일 처리 결과 확인 후 삭제하세요.');
 if(kind==='INVITATION'&&!t.subject&&!(t.invitation?.status==='CREATE_FAILED'&&t.invitation.errorCode==='CREATE_FAILED')&&!(t.invitation?.status==='REVIEW_REQUIRED'&&t.invitation.errorCode==='EXISTING_ACCOUNT'))reasons.push('인증 계정 생성 결과가 불명확합니다. 먼저 초대 복구 조회를 진행하세요.');
 return{...t,history,reasons:[...reasons,...history],allowed:reasons.length===0&&history.length===0};
}
const publicOperation=({subject,subjectHash,worker,leaseUntil,...d}:Operation)=>({...d,retryAfter:leaseUntil});
export async function handleUserDeletions(a:{path:string;method:string;url:URL;user:User;repo:Repository;local:boolean;body:()=>Promise<unknown>;provider?:()=>DeletionProvider}){
 if(a.path!=='/api/admin/user-deletions'&&a.path!=='/api/admin/user-deletions/retry')return null;
 requireAdmin(a.user);const {repo}=a;let remote:DeletionProvider|undefined,configured=a.local;let configurationIssue:string|null=null;
 try{remote=(a.provider??configuredDeletion)();configured=true;}catch(e){configurationIssue=e instanceof ApiError&&e.code==='DELETION_DISABLED'?'DELETION_DISABLED':'DELETION_CONFIGURATION_INVALID';/* Never expose provider errors or credentials. */}
 if(a.method==='GET'){
  const state=await repo.control(),targets=[];
  for(const [kind,id]of [...state.users.map(u=>['USER',u.id]as const),...(state.invitations??[]).filter(i=>!i.userId).map(i=>['INVITATION',i.id]as const)]){const e=await deletionEligibility(state,repo,a.user.id,kind,id);const op=state.userDeletions?.find(d=>d.targetKind===kind&&d.targetId===id);targets.push({targetKind:kind,targetId:id,displayName:e.displayName,email:e.email,departments:state.departments.filter(d=>e.departmentIds.includes(d.id)).map(d=>d.name),history:e.history,reasons:e.reasons,allowed:e.allowed&&(a.local||configured),operation:op?publicOperation(op):null});}
  return json({configured,configurationIssue:configured?null:configurationIssue,targets,operations:(state.userDeletions??[]).map(publicOperation)});
 }
 if(!a.local&&!remote&&a.method==='POST')throw new ApiError(503,'DELETION_NOT_CONFIGURED','사용자 삭제 서버 설정 및 권한을 먼저 준비하세요.');
 if(a.method!=='POST')throw new ApiError(405,'METHOD_NOT_ALLOWED','지원하지 않는 메서드입니다.');
 if(!repo.writable||!repo.commitLedger)throw new ApiError(503,'WRITE_NOT_VERIFIED','검증된 저장소 쓰기가 필요합니다.');
 const commit=repo.commitLedger.bind(repo),worker=randomUUID(),now=()=>Date.now();
 const admin=(s:Control)=>{const u=s.users.find(u=>u.id===a.user.id&&u.subject===a.user.subject&&u.status==='ACTIVE');if(!u)throw new ApiError(401,'UNAUTHENTICATED','관리자 로그인이 필요합니다.');requireAdmin(u);return u;};
 const audit=(s:Control,d:Operation)=>{s.audit.push({id:randomUUID(),actorUserId:a.user.id,departmentId:null,entityType:'USER',entityId:d.targetId,action:'USER_DELETION_UPDATED',occurredAt:new Date().toISOString(),reason:d.reason,before:null,after:{deletionId:d.id,targetId:d.targetId,targetKind:d.targetKind,displayName:d.displayName,maskedEmail:d.maskedEmail,status:d.status,auth0Result:d.auth0Result,dbResult:d.dbResult,errorCode:d.errorCode??null}});};
 let operation:Operation;
 if(a.path.endsWith('/retry')){const {id}=z.object({id:z.uuid()}).strict().parse(await a.body());const state=await repo.control();operation=state.userDeletions?.find(d=>d.id===id)!;if(!operation)throw new ApiError(404,'DELETION_NOT_FOUND','삭제 요청을 찾을 수 없습니다.');}
 else{const input=inputSchema.parse(await a.body());const state=await repo.control();const existing=state.userDeletions?.find(d=>d.id===input.requestId);if(existing){if(existing.targetId!==input.targetId||existing.targetKind!==input.targetKind||existing.reason!==input.reason)throw new ApiError(409,'REQUEST_ID_REUSED','같은 삭제 요청 ID를 다른 내용에 사용할 수 없습니다.');operation=existing;}
 else{
  const other=state.userDeletions?.find(d=>d.targetId===input.targetId&&d.targetKind===input.targetKind);if(other)return json({operation:publicOperation(other)},other.status==='COMPLETED'?200:202);
  const eligible=await deletionEligibility(state,repo,a.user.id,input.targetKind,input.targetId);if(!eligible.allowed)throw new ApiError(409,'USER_DELETE_RESTRICTED',eligible.reasons.join(' ')+' 사용중지를 이용하세요.');
  if(eligible.subject?.startsWith('auth0|')){if(!remote)throw new ApiError(503,'DELETION_NOT_CONFIGURED','delete:users 권한과 서버 삭제 설정을 준비하세요.');await remote.ready();}else if(!a.local&&eligible.subject)throw new ApiError(409,'IDENTITY_REVIEW_REQUIRED','운영 인증 계정을 확인하세요.');
  await commit(async s=>{admin(s);if(s.userDeletions?.some(d=>d.id===input.requestId||d.targetId===input.targetId&&d.targetKind===input.targetKind))throw new ApiError(409,'DELETION_EXISTS','삭제 요청이 이미 접수됐습니다. 상태를 조회하세요.');const e=await deletionEligibility(s,repo,a.user.id,input.targetKind,input.targetId);if(!e.allowed)throw new ApiError(409,'USER_DELETE_RESTRICTED',e.reasons.join(' '));if(e.user)e.user.status='DISABLED';const stamp=new Date().toISOString();const d:Operation={id:input.requestId,targetId:input.targetId,targetKind:input.targetKind,...(e.subject?{subject:e.subject,subjectHash:hash(e.subject)}:{}),displayName:e.displayName,maskedEmail:mask(e.email),requestedBy:a.user.id,requestedAt:stamp,updatedAt:stamp,reason:input.reason,status:'REQUESTED',auth0Result:e.subject?.startsWith('auth0|')?'PENDING':'NOT_APPLICABLE',dbResult:'BLOCKED',worker,leaseUntil:0};(s.userDeletions??=[]).push(d);audit(s,d);return s;});operation=(await repo.control()).userDeletions!.find(d=>d.id===input.requestId)!;
 }}
 if(operation.status==='COMPLETED')return json({operation:publicOperation(operation)});
 if(operation.leaseUntil>now())return json({operation:publicOperation(operation)},202);
 if(operation.subject?.startsWith('auth0|')){if(!remote)throw new ApiError(503,'DELETION_NOT_CONFIGURED','삭제 서버 설정을 확인하세요.');await remote.ready();}
 const claimed=await commit(s=>{admin(s);const d=s.userDeletions!.find(d=>d.id===operation.id)!;if(d.status==='COMPLETED')return s;if(d.leaseUntil>now())throw new ApiError(409,'DELETION_BUSY','삭제 작업 처리 중입니다. 잠시 후 상태를 확인하세요.');d.worker=worker;d.leaseUntil=now()+120000;d.status='PROCESSING';d.updatedAt=new Date().toISOString();audit(s,d);return s;});
 if(claimed.userDeletions!.find(d=>d.id===operation.id)!.status==='COMPLETED')return json({operation:publicOperation(claimed.userDeletions!.find(d=>d.id===operation.id)!)});
 const owned=(s:Control)=>{admin(s);const d=s.userDeletions!.find(d=>d.id===operation.id)!;if(d.worker!==worker)throw new ApiError(409,'DELETION_BUSY','다른 삭제 요청이 처리 중입니다.');return d;};
 try{
  let absent=operation.auth0Result==='NOT_APPLICABLE';
  if(!absent&&operation.subject){if(await remote!.exists(operation.subject))await remote!.remove(operation.subject);if(await remote!.exists(operation.subject))throw new ApiError(503,'DELETE_UNKNOWN','Auth0 계정 부재를 확인하지 못했습니다.');absent=true;}
  if(!absent)throw new ApiError(503,'DELETE_UNKNOWN','인증 계정 결과 확인이 필요합니다.');
  await commit(s=>{const d=owned(s);d.auth0Result=d.auth0Result==='NOT_APPLICABLE'?'NOT_APPLICABLE':'ABSENT';d.updatedAt=new Date().toISOString();audit(s,d);return s;});
  await commit(async s=>{const d=owned(s);const e=await deletionEligibility(s,repo,a.user.id,d.targetKind,d.targetId);if(e.history.length)throw new ApiError(409,'DELETE_DB_FAILED','새 업무 이력 또는 보존 참조가 발견돼 정리를 중단했습니다.');
   if(d.targetKind==='USER'){s.assignments=s.assignments.filter(x=>x.userId!==d.targetId);s.invitations=(s.invitations??[]).filter(i=>i.userId!==d.targetId);s.users=s.users.filter(u=>u.id!==d.targetId);}else s.invitations=(s.invitations??[]).filter(i=>i.id!==d.targetId);
   d.status='COMPLETED';d.dbResult='COMPLETED';d.leaseUntil=0;d.updatedAt=new Date().toISOString();delete d.subject;delete d.errorCode;audit(s,d);return s;
  });
 }catch(e){const code=e instanceof ApiError?e.code:'DELETE_DB_FAILED';try{await commit(s=>{const d=owned(s);if(d.status==='COMPLETED')return s;d.status=code==='DELETE_UNKNOWN'?'UNKNOWN':'FAILED';if(!['ABSENT','NOT_APPLICABLE'].includes(d.auth0Result))d.auth0Result=code==='DELETE_REMOTE_FAILED'?'FAILED':'UNKNOWN';d.errorCode=code==='DELETE_REMOTE_FAILED'?'DELETE_REMOTE_FAILED':code==='DELETE_UNKNOWN'?'DELETE_UNKNOWN':'DELETE_DB_FAILED';d.leaseUntil=0;d.updatedAt=new Date().toISOString();audit(s,d);return s;});}catch{throw new ApiError(503,'DELETE_DB_FAILED','삭제 상태 저장에 실패했습니다. 대상 계정은 차단된 상태입니다. 2분 후 삭제 상태를 조회하고 재확인하세요.');}}
 const saved=(await repo.control()).userDeletions!.find(d=>d.id===operation.id)!;return json({operation:publicOperation(saved)},saved.status==='COMPLETED'?200:202);
}
