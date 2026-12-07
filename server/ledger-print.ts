const escape = (value: unknown) => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
const amount = (value: number | null) => value === null ? '미설정' : value.toLocaleString('ko-KR');
const createdDate = (value: string) => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(value));
export function ledgerPrint(input: { department: string; from: string; to: string; carry: number | null; income: number; expense: number; balance: number | null; rows: { date: string; type: string; account: string; description: string; remark: string; income: number | null; expense: number | null; balance: number | null; author: string; createdAt: string; deleted: boolean }[] }) {
  const rows = input.rows.map(r => `<tr${r.deleted ? ' class="deleted"' : ''}><td>${escape(r.date)}</td><td>${escape(r.type)}</td><td>${escape(r.account)}</td><td class="description">${escape(r.description)}${r.remark ? `<br>${escape(r.remark)}` : ''}</td><td class="money">${r.income === null ? '—' : amount(r.income)}</td><td class="money">${r.expense === null ? '—' : amount(r.expense)}</td><td class="money">${amount(r.balance)}</td><td>${escape(r.author)}</td><td>${escape(createdDate(r.createdAt))}</td></tr>`).join('');
  const summary = [['이월금', input.carry], ['수입금', input.income], ['지출금', input.expense], ['기간잔액', input.balance]].map(([label, value]) => `<div class="summary-item"><span>${label}</span><strong>${amount(value as number | null)}${value === null ? '' : '원'}</strong></div>`).join('');
  return `<!doctype html><html lang="ko"><head><meta charset="utf-8"><title>${escape(input.department)} 수입·지출 장부</title><style>
@page{size:A4 portrait;margin:6mm 3mm}
*{box-sizing:border-box}body{margin:0;font:8pt 'Malgun Gothic',sans-serif;color:#000;background:#fff}
h1{text-align:center;font-size:22pt;font-weight:700;line-height:1.25;margin:0 0 3mm}
.period{text-align:center;font-size:11pt;margin:0 0 4mm}
.report-header{break-inside:avoid;page-break-inside:avoid;break-after:avoid}
.summary{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));border:1px solid #000;margin:0 0 4mm;break-inside:avoid}
.summary-item{text-align:center;padding:2.2mm 1mm}.summary-item+.summary-item{border-left:1px solid #000}
.summary-item span{display:block;font-size:11pt;margin-bottom:.6mm}.summary-item strong{display:block;font-size:14pt;font-weight:700;font-variant-numeric:tabular-nums;overflow-wrap:anywhere}
table{width:100%;table-layout:fixed;border-collapse:collapse}th,td{border:1px solid #999;padding:1.5mm 1mm;vertical-align:middle;text-align:center;overflow-wrap:anywhere}
th{background:#eee;color:#000;font-weight:700;print-color-adjust:exact;-webkit-print-color-adjust:exact}thead{display:table-header-group}
.money{text-align:right;font-variant-numeric:tabular-nums}.description{text-align:left}.deleted{text-decoration:line-through;color:#000}
tr{break-inside:avoid;page-break-inside:avoid}
@media screen{body{width:204mm;margin:0 auto;padding:6mm 0}}
</style></head><body><header class="report-header"><h1>${escape(input.department)} 수입·지출 장부</h1><p class="period">조회기간 : ${escape(input.from)} ~ ${escape(input.to)}</p><section class="summary" aria-label="장부 합계">${summary}</section></header><table><colgroup><col style="width:10%"><col style="width:4%"><col style="width:10%"><col style="width:25%"><col style="width:10%"><col style="width:10%"><col style="width:12%"><col style="width:9%"><col style="width:10%"></colgroup><thead><tr><th>거래일</th><th>유형</th><th>계정</th><th>적요·비고</th><th>수입</th><th>지출</th><th>거래 후 잔액</th><th>작성자</th><th>작성일</th></tr></thead><tbody>${rows || '<tr><td colspan="9">조회된 거래가 없습니다.</td></tr>'}</tbody></table></body></html>`;
}
