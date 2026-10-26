// Literal financial vocabulary supplies classification only. It never translates
// a headline or infers a transaction amount, counterparty or completion status.
const rules: [string, RegExp][] = [
  ['capital-flows', /投资|投資|투자|استثمار|يستثمر|تستثمر|استحواذ|تمويل|निवेश|инвестици|investissement|inversi[oó]n|investimento|investi[çc][aã]o|investition|yat[ıi]r[ıi]m/iu],
  ['family-offices', /家族办公室|家族辦公室|ファミリーオフィス|패밀리오피스|المكاتب العائلية|مكاتب عائلية|مكتب عائلي|семейный офис|oficina familiar|escritório familiar/iu],
  ['sovereign-wealth', /主权财富基金|主權財富基金|ソブリン[・ ]?ウェルス[・ ]?ファンド|국부펀드|صندوق سيادي|الصناديق السيادية|суверенный фонд|fonds souverain|fondo soberano|fundo soberano/iu],
  ['private-equity', /私募股权|私募股權|プライベート[・ ]?エクイティ|사모펀드|الاسهم الخاصة|прямые инвестиции|capital[ -]investissement|capital privado/iu],
  ['venture-capital', /风险投资|風險投資|ベンチャーキャピタル|벤처캐피탈|راس المال الجريء|راس المال المخاطر|венчурн|capital[ -]risque|capital de riesgo|capital de risco/iu],
  ['private-credit', /私人信贷|私人信貸|私募信贷|プライベート[・ ]?クレジット|사모대출|الائتمان الخاص|частный кредит|crédit privé|crédito privado/iu],
];
export function internationalInvestmentDomains(text:string):string[]{
  const normalized=text.normalize('NFKC').replace(/[\u064b-\u065f\u0670\u0640]/g,'').replace(/[أإآ]/g,'ا');
  return rules.filter(([,pattern])=>pattern.test(normalized)).map(([domain])=>domain);
}
