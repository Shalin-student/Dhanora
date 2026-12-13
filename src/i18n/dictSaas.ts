import type { BilingualEntry } from './dictCore';

export const DICT_SAAS = {
  // Public SaaS Portal
  'pub.brandTagline': {
    en: 'Family Wealth, Planning & Privacy',
    gu: 'પરિવારની સંપત્તિ, આયોજન અને ગોપનીયતા',
  },
  'pub.navFeatures': { en: 'Features', gu: 'સુવિધાઓ' },
  'pub.navCalculators': { en: 'Calculators', gu: 'કેલ્ક્યુલેટર' },
  'pub.navPricing': { en: 'Pricing', gu: 'કિંમતો' },
  'pub.navFaq': { en: 'FAQ', gu: 'પ્રશ્નોત્તરી' },
  'pub.signInBtn': { en: 'Sign in', gu: 'સાઇન ઇન' },
  'pub.createAccountBtn': { en: 'Create free account', gu: 'મફત ખાતું બનાવો' },
  'pub.heroBadge': {
    en: 'Private family financial planner • Zero netbanking passwords • EN / ગુજ',
    gu: 'ખાનગી પરિવાર સંપત્તિ આયોજન • બેંક પાસવર્ડ વિના · EN / ગુજ',
  },
  'pub.heroTitle': {
    en: 'Where did our money go this month?',
    gu: 'આ મહિને આપણા પૈસા ક્યાં ખર્ચાયા?',
  },
  'pub.heroSub': {
    en: 'Your family’s monthly account book — see what came in, where it went, and who can view it, without sharing bank passwords.',
    gu: 'તમારા પરિવારનો માસિક હિસાબ — આ મહિને કેટલી આવક થઈ, ક્યાં ખર્ચ થયો અને પરિવારમાં કોણ શું જોઈ શકે તે સ્પષ્ટ જુઓ.',
  },
  'pub.heroRiskReversal': {
    en: 'Sample data shown in INR · Switch EN / ગુજ anytime · No credit card required',
    gu: 'ભારતીય રૂપિયા (₹) માં નમૂના હિસાબ · ગમે ત્યારે EN / ગુજ બદલો · કોઈ કાર્ડ જરૂરી નથી',
  },
  'pub.ctaStartFree': { en: 'Explore a sample month', gu: 'નમૂના મહિનો તપાસો' },
  'pub.ctaSampleFamily': {
    en: 'Explore a sample month',
    gu: 'નમૂના મહિનો તપાસો',
  },
  'pub.ctaCalculators': { en: 'Try Tax & SIP Calculators', gu: 'ટેક્સ અને SIP કેલ્ક્યુલેટર વાપરો' },
  'pub.maskToggleHide': { en: 'Hide amounts (Privacy)', gu: 'રકમ છુપાવો (ગોપનીયતા)' },
  'pub.maskToggleShow': { en: 'Show amounts', gu: 'રકમ બતાવો' },
  'pub.sampleStatementEyebrow': {
    en: 'Sample household statement',
    gu: 'નમૂના પરિવારનું માસિક સ્ટેટમેન્ટ',
  },
  'pub.statementMoneyIn': { en: 'Money in', gu: 'કુલ આવક' },
  'pub.statementMoneyOut': { en: 'Money out', gu: 'કુલ ખર્ચ' },
  'pub.statementRemaining': { en: 'Remaining cash', gu: 'બાકી બચત' },
  'pub.statementInspectPrompt': {
    en: 'Click Groceries (or any row below) to see the entries that make up its total:',
    gu: 'તેનો કુલ ખર્ચ કઈ નોંધોથી બન્યો છે તે જોવા “કરિયાણું અને રાશન” પર ક્લિક કરો:',
  },
  'pub.statementOpenFull': {
    en: 'Open full sample household',
    gu: 'આખો નમૂના પરિવાર ખોલો',
  },
  'pub.demoSectionTitle': {
    en: 'See how three everyday questions work in Dhanora (ધનોરા)',
    gu: 'પરિવારના ત્રણ રોજિંદા સવાલો ધનોરામાં કેવી રીતે ઉકેલાય છે તે જુઓ',
  },
  'pub.demoSectionSub': {
    en: 'Try each live workflow right here, then open the sample household or calculator to go further.',
    gu: 'દરેક લાઇવ ઉદાહરણ અહીં જ અજમાવો, અને વધુ વિગત માટે નમૂના પરિવાર અથવા કેલ્ક્યુલેટર ખોલો.',
  },
  'pub.demo1Eyebrow': { en: '1 · Follow one expense', gu: '૧ · એક ખર્ચની પૂરી સફર' },
  'pub.demo1Title': {
    en: 'From grocery receipt to the monthly total',
    gu: 'દુકાનની પાવતીથી લઈને માસિક કુલ સરવાળા સુધી',
  },
  'pub.demo1Desc': {
    en: 'Add a milk & vegetable entry and watch the Groceries total, remaining cash, and ledger update in one place.',
    gu: 'દૂધ અને શાકભાજીની એક નોંધ ઉમેરો અને જુઓ કે કરિયાણાનો સરવાળો, બાકી રોકડ અને ખાતાવહી તરત કેવી રીતે અપડેટ થાય છે.',
  },
  'pub.demo1BeforeBtn': { en: 'Before new entry (3 bills)', gu: 'નવી નોંધ પહેલાં (૩ બિલ)' },
  'pub.demo1AfterBtn': { en: 'Add ₹450 Amul Milk Bill', gu: '₹450 અમૂલ દૂધનું બિલ ઉમેરો' },
  'pub.demo1DestBtn': { en: 'Inspect this total in Sample Household →', gu: 'નમૂના પરિવારમાં આ સરવાળો જુઓ →' },
  'pub.demo2Eyebrow': { en: '2 · Family role permissions', gu: '૨ · પરિવારની ભૂમિકા મુજબ ગોપનીયતા' },
  'pub.demo2Title': {
    en: 'Who in the family is allowed to see what',
    gu: 'પરિવારમાં કોણ કઈ વિગતો જોઈ શકે છે',
  },
  'pub.demo2Desc': {
    en: 'Select a real workspace role to inspect what is visible, read-only, or hidden in Dhanora.',
    gu: 'સાચી એપમાં પાર્ટનર, આશ્રિત કે સલાહકારને શું દેખાય અને શું ખાનગી રહે છે તે અહીં પસંદ કરીને જુઓ.',
  },
  'pub.demoRolePartnerNote': {
    en: 'Sees shared budgets, household accounts & transactions; cannot alter owner billing.',
    gu: 'સંયુક્ત બજેટ, ખાતા અને વ્યવહારો જોઈ-ઉમેરી શકે છે; માલિકનું બિલિંગ બદલી શકતા નથી.',
  },
  'pub.demoRoleDependentNote': {
    en: 'Sees only their own ₹2,500 allowance and personal goals; parents’ income and net worth stay hidden.',
    gu: 'માત્ર પોતાનું ₹2,500 ભથ્થું અને અંગત લક્ષ્યો જુએ છે; માતા-પિતાની આવક કે કુલ સંપત્તિ દેખાતી નથી.',
  },
  'pub.demoRoleAdvisorNote': {
    en: 'Read-only access to planning reports & tax numbers; transactions cannot be edited and private emergency notes stay hidden.',
    gu: 'માત્ર આયોજન રિપોર્ટ અને ટેક્સ આંકડા વાંચી શકે છે; હિસાબ બદલી શકતા નથી અને કટોકટી નોંધ છુપાયેલી રહે છે.',
  },
  'pub.demo2DestBtn': { en: 'Compare Role Views at Sign In →', gu: 'સાઇન ઇનમાં ભૂમિકા દૃશ્ય તપાસો →' },
  'pub.demo3Eyebrow': { en: '3 · Decision planner preview', gu: '૩ · નિર્ણય કેલ્ક્યુલેટર પૂર્વાવલોકન' },
  'pub.demo3Title': {
    en: 'Change one assumption and see your Old vs New Tax result shift',
    gu: 'એક વિગત બદલીને જૂના અને નવા ટેક્સનો ફરક તરત જુઓ',
  },
  'pub.demo3Desc': {
    en: 'Slide 80C + 80D exemptions on ₹15,00,000 annual income to see which regime saves more tax.',
    gu: '₹15,00,000 વાર્ષિક આવક પર 80C + 80D બચત બદલીને જુઓ કે કઈ વ્યવસ્થા વધુ ટેક્સ બચાવે છે.',
  },
  'pub.demo3IncomeLabel': { en: 'Annual Household Income (Fixed example)', gu: 'વાર્ષિક આવક (ઉદાહરણ)' },
  'pub.demo3DeductionLabel': { en: '80C + 80D + Home Loan Exemptions', gu: '80C + 80D + હોમ લોન કરમુક્તિ' },
  'pub.demo3DestBtn': { en: 'Open Full Tax & FIRE Planners →', gu: 'પૂર્ણ ટેક્સ અને FIRE પ્લાનર ખોલો →' },
  'pub.bottomCtaTitle': {
    en: 'Give your family complete financial clarity in under 3 minutes.',
    gu: '3 મિનિટમાં તમારા પરિવારને સંપૂર્ણ નાણાકીય સ્પષ્ટતા આપો.',
  },
  'pub.bottomCtaSub': {
    en: 'Start free forever or unlock Family Plus at ₹1 intro pricing — zero commissions, zero dark patterns.',
    gu: 'કાયમ મફત શરૂ કરો અથવા ₹1 પ્રારંભિક કિંમતે પરિવાર પ્લસ અનલૉક કરો — કોઈ કમિશન કે છુપા ચાર્જ નહીં.',
  },
  'pub.navMenuAria': { en: 'Toggle navigation menu', gu: 'નેવિગેશન મેનૂ ખોલો' },
  'pub.mobileCompanionLabel': { en: 'Mobile Synced View', gu: 'મોબાઇલ સિંક દૃશ્ય' },
  'pub.mobileAllowanceCard': { en: 'Monthly Cashflow Calm', gu: 'માસિક રોકડ સંતુલન' },
  'pub.trust1': { en: 'No bank passwords, ever', gu: 'બેંક પાસવર્ડ ક્યારેય જરૂરી નથી' },
  'pub.trust2': {
    en: 'Private on your device & synced to invited family devices',
    gu: 'તમારા ઉપકરણ પર સુરક્ષિત અને આમંત્રિત પરિવાર ઉપકરણોમાં સિંક',
  },
  'pub.trust3': { en: 'Export JSON/CSV anytime', gu: 'ગમે ત્યારે CSV/JSON નિકાસ' },
  'pub.modulesTitle': { en: 'Everything in one calm family plan', gu: 'સમગ્ર પરિવારનું આર્થિક આયોજન એક જગ્યાએ' },
  'pub.modulesSub': {
    en: 'Seven color-coded modules built for daily clarity, long-term wealth, and family readiness.',
    gu: 'રોજિંદા ખર્ચ, લાંબા ગાળાની સંપત્તિ અને પરિવારની સુરક્ષા માટે સાત વિભાગો.',
  },
  'pub.mod1Title': { en: 'Cashflow & Reconciliation', gu: 'રોકડ પ્રવાહ અને હિસાબ મેળવણી' },
  'pub.mod1Desc': {
    en: 'Split bills across family members, clear pending bank rows, and reconcile closing balances.',
    gu: 'પરિવારના સભ્યો વચ્ચે બિલ વહેંચો, પેન્ડિંગ નોંધો ક્લિયર કરો અને બેંક બેલેન્સ મેળવો.',
  },
  'pub.mod2Title': { en: '50/30/20 & Rollover Budgets', gu: '50/30/20 અને રોલઓવર બજેટ' },
  'pub.mod2Desc': {
    en: 'Zero-based envelopes, carry-forward rollover balances, and live daily spending pace alerts.',
    gu: 'ઝીરો-બેઝ્ડ બજેટ, રોલઓવર બેલેન્સ અને દૈનિક ખર્ચ ગતિની ચેતવણીઓ.',
  },
  'pub.mod3Title': { en: 'SIP Portfolio & Compound Growth', gu: 'SIP પોર્ટફોલિયો અને ચક્રવૃદ્ધિ વૃદ્ધિ' },
  'pub.mod3Desc': {
    en: 'Track equities, mutual funds, gold, and FDs alongside 20-year step-up wealth projections.',
    gu: 'શેર, મ્યુચ્યુઅલ ફંડ, સોનું અને FD સાથે 20 વર્ષની SIP વૃદ્ધિ આગાહી.',
  },
  'pub.mod4Title': { en: 'Goals & Debt Snowball/Avalanche', gu: 'બચત લક્ષ્યો અને લોન પતાવટ' },
  'pub.mod4Desc': {
    en: 'Simulate extra monthly loan payments to compare interest saved and debt-free months.',
    gu: 'વધારાના લોન હપ્તાથી બચતું વ્યાજ અને લોન-મુક્ત તારીખ તપાસો.',
  },
  'pub.mod5Title': { en: 'FIRE & Tax Regime Calculators', gu: 'FIRE અને ટેક્સ વ્યવસ્થા તુલના' },
  'pub.mod5Desc': {
    en: 'Compare FY 2026-27 Old vs New Tax Regimes, Rent vs Buy, Prepay vs Invest, and FIRE age tables.',
    gu: 'FY 2026-27 જૂનો વિ. નવો ટેક્સ, ભાડું વિ. ખરીદી, પ્રી-પે વિ. રોકાણ અને FIRE કોષ્ટક.',
  },
  'pub.mod6Title': { en: 'Insurance & Nominee Safety Pack', gu: 'વીમો અને નોમિની સુરક્ષા પેક' },
  'pub.mod6Desc': {
    en: 'Detect term cover protection gaps, audit missing nominees, and print an emergency guide without passwords.',
    gu: 'ટર્મ વીમાની ખામી, ખૂટતા નોમિની શોધો અને પાસવર્ડ વિના કટોકટી માર્ગદર્શિકા પ્રિન્ટ કરો.',
  },
  'pub.mod7Title': { en: 'Multi-Device & Role Access', gu: 'બહુ-ઉપકરણ અને ભૂમિકા સુરક્ષા' },
  'pub.mod7Desc': {
    en: 'Roles are detected cleanly from sign-in/sign-up for Owners, Partners, Dependents, and Advisors.',
    gu: 'સાઇન ઇન / સાઇન અપ વખતે માલિક, ભાગીદાર, આશ્રિત અને સલાહકારની ભૂમિકા ઓટોમેટિક ઓળખાય છે.',
  },
  'pub.calcsTitle': { en: 'Try the decision calculators right here', gu: 'અહીં જ નાણાંકીય નિર્ણય કેલ્ક્યુલેટર અજમાવો' },
  'pub.calcsSub': {
    en: 'Free forever — calculate Old vs New tax savings, FIRE corpus, Rent vs Buy, or Loan Prepay vs Invest.',
    gu: 'કાયમ મફત — જૂનો/નવો ટેક્સ, FIRE, ભાડું વિ. ખરીદી અને લોન પ્રી-પે ગણતરી કરો.',
  },
  'pub.faqTitle': { en: 'Questions, answered', gu: 'વારંવાર પૂછાતા પ્રશ્નો' },
  'pub.faq1Q': {
    en: 'Do I have to share my bank password or OTP?',
    gu: 'શું મારે મારો બેંક પાસવર્ડ કે OTP આપવો પડશે?',
  },
  'pub.faq1A': {
    en: 'Never. Dhanora (ધનોરા) stores no bank credentials. Add entries manually or import statements locally with full CSV/JSON ownership.',
    gu: 'ક્યારેય નહીં. Dhanora (ધનોરા) બેંક પાસવર્ડ માંગતું નથી. CSV/JSON આયાત અથવા મેન્યુઅલ એન્ટ્રી દ્વારા સંપૂર્ણ નિયંત્રણ તમારી પાસે રહે છે.',
  },
  'pub.faq2Q': {
    en: 'How does role security work for Partners, Children, and Advisors?',
    gu: 'ભાગીદાર, બાળકો અને સલાહકાર માટે ભૂમિકા સુરક્ષા કેવી રીતે કામ કરે છે?',
  },
  'pub.faq2A': {
    en: 'Your role (Owner, Partner, Dependent, or Advisor) is detected directly from your Sign In or Sign Up account — never switched manually inside the workspace. Advisors cannot view private emergency safety notes.',
    gu: 'તમારી ભૂમિકા સાઇન ઇન કે સાઇન અપ ખાતા પરથી આપોઆપ નક્કી થાય છે — અંદરથી બદલી શકાતી નથી. સલાહકાર ખાનગી કટોકટી નોંધ જોઈ શકતા નથી.',
  },
  'pub.faq3Q': {
    en: 'Is Dhanora (ધનોરા) an investment adviser or broker?',
    gu: 'શું Dhanora (ધનોરા) કોઈ રોકાણ સલાહકાર કે બ્રોકર છે?',
  },
  'pub.faq3A': {
    en: 'No. We sell zero mutual funds or insurance and earn no commissions. Subscriptions keep the software independent.',
    gu: 'ના. અમે કોઈ વીમો કે મ્યુચ્યુઅલ ફંડ વેચતા નથી કે કમિશન લેતા નથી. માત્ર સબ્સ્ક્રિપ્શન દ્વારા સ્વતંત્ર સેવા આપીએ છીએ.',
  },
  'pub.faq4Q': {
    en: 'What happens after the 30-day Family Plus trial?',
    gu: '30 દિવસના પરિવાર પ્લસ ટ્રાયલ પછી શું થાય છે?',
  },
  'pub.faq4A': {
    en: 'There is no auto-renewal trap. You keep everything on the Free tier forever or renew Plus whenever you want.',
    gu: 'કોઈ ઓટો-રિન્યુઅલ જાળ નથી. તમે કાયમ મફત પ્લાનમાં ડેટા સાચવી શકો છો અથવા પસંદગી મુજબ પ્લસ અપગ્રેડ કરી શકો છો.',
  },
  'pub.faq5Q': {
    en: 'Does everything work in both English and Gujarati?',
    gu: 'શું સમગ્ર વેબસાઇટ અંગ્રેજી અને ગુજરાતી બંને ભાષામાં ચાલે છે?',
  },
  'pub.faq5A': {
    en: 'Yes — press the EN / ગુજ switcher anytime on landing pages, login, lock screen, calculators, reports, and safety packs.',
    gu: 'હા — હોમપેજ, લોગિન, કેલ્ક્યુલેટર, રિપોર્ટ્સ અને સુરક્ષા પેક સહિત ગમે ત્યાંથી EN / ગુજ સ્વિચ કરી શકાય છે.',
  },
  'pub.footerDisclaimer': {
    en: 'Ad-free family wealth planner. Not an investment adviser or broker. Made for clarity & privacy.',
    gu: 'જાહેરાત-મુક્ત પરિવાર સંપત્તિ આયોજક. કોઈ બ્રોકર કે સલાહકાર નથી. સ્પષ્ટતા અને ગોપનીયતા માટે નિર્મિત.',
  },
  'pub.tryAdvisorDemo': { en: 'Preview Advisor Role', gu: 'સલાહકાર ભૂમિકા જુઓ' },

  // Auth Pages (Sign In / Sign Up)
  'auth.backHome': { en: 'Back to Home', gu: 'હોમપેજ પર પાછા' },
  'auth.trustBadge': {
    en: 'PBKDF2-SHA256 Protected • Role Auto-Detection',
    gu: 'PBKDF2-SHA256 સુરક્ષિત લોગિન • ભૂમિકા ઓટો-ઓળખ',
  },
  'auth.signinTitle': { en: 'Sign in to your household', gu: 'તમારા પરિવાર ખાતામાં સાઇન ઇન કરો' },
  'auth.signupTitle': { en: 'Create your household account', gu: 'તમારું પરિવાર ખાતું બનાવો' },
  'auth.roleAutoNote': {
    en: 'Role permissions (Owner, Partner, Dependent, or Advisor) are locked to the account you sign in with — there is no manual role switcher inside the app.',
    gu: 'તમારી ભૂમિકા (માલિક, ભાગીદાર, આશ્રિત કે સલાહકાર) તમે જે ખાતાથી સાઇન ઇન કરો છો તેમાંથી જ નક્કી થાય છે — એપની અંદર કોઈ મેન્યુઅલ ભૂમિકા વિકલ્પ નથી.',
  },
  'auth.quickRoleHeading': {
    en: 'Instant Role Preview (One-Click Demo Sign-In)',
    gu: 'ત્વરિત ભૂમિકા પરીક્ષણ (એક-ક્લિક ડેમો લોગિન)',
  },
  'auth.roleAdvisorBadge': { en: 'Advisor', gu: 'સલાહકાર' },
  'auth.privacyFooter': {
    en: 'Saved privately on your device first and synced to your isolated family account book across phones and laptops.',
    gu: 'તમારો હિસાબ પહેલા તમારા ઉપકરણ પર સાચવાય છે અને પછી પરિવારના ફોન-લેપટોપ વચ્ચે ખાનગી રીતે સિંક થાય છે.',
  },
  'auth.tabSignIn': { en: 'Sign In', gu: 'સાઇન ઇન' },
  'auth.tabSignUp': { en: 'Create Free Account', gu: 'નવું ખાતું બનાવો' },
  'auth.fullName': { en: 'Your Name', gu: 'તમારું નામ' },
  'auth.namePlaceholder': { en: 'e.g. Aarav Patel', gu: 'દા.ત. આરવ પટેલ' },
  'auth.householdLabel': { en: 'Household Name (Optional)', gu: 'પરિવારનું નામ (વૈકલ્પિક)' },
  'auth.householdPlaceholder': { en: 'e.g. The Patel Family', gu: 'દા.ત. પટેલ પરિવાર' },
  'auth.householdOptionalHint': {
    en: 'You can edit household name, members & currency anytime in Settings.',
    gu: 'પરિવારનું નામ, સભ્યો અને ચલણ તમે ગમે ત્યારે સેટિંગ્સમાંથી બદલી શકો છો.',
  },
  'auth.errNameField': { en: 'Enter your name to personalize your household.', gu: 'તમારું નામ દાખલ કરો.' },
  'auth.errEmailField': { en: 'Enter a valid email address.', gu: 'માન્ય ઇમેઇલ સરનામું દાખલ કરો.' },
  'auth.errPwField': {
    en: 'Password must be at least 6 characters.',
    gu: 'પાસવર્ડ ઓછામાં ઓછા 6 અક્ષરનો હોવો જોઈએ.',
  },
  'auth.accountRoleLabel': { en: 'Account Role', gu: 'ખાતાની ભૂમિકા' },
  'auth.roleAdminOpt': { en: 'Household Owner (Admin)', gu: 'પરિવાર માલિક (એડમિન)' },
  'auth.rolePartnerOpt': { en: 'Partner / Co-Manager', gu: 'ભાગીદાર / સહ-સંચાલક' },
  'auth.roleDependentOpt': { en: 'Dependent / Student View', gu: 'આશ્રિત / વિદ્યાર્થી દૃશ્ય' },
  'auth.roleAdvisorOpt': { en: 'Family Finance Advisor', gu: 'પરિવાર આર્થિક સલાહકાર' },
  'auth.planChoiceLabel': { en: 'Selected Plan', gu: 'પસંદ કરેલ પ્લાન' },
  'auth.emailLabel': { en: 'Email Address', gu: 'ઇમેઇલ સરનામું' },
  'auth.passwordLabel': { en: 'Password / Passphrase', gu: 'પાસવર્ડ / પાસફ્રેઝ' },
  'auth.passwordPlaceholder': { en: 'At least 6 characters (12+ recommended)', gu: 'ઓછામાં ઓછા 6 અક્ષરો (12+ શ્રેષ્ઠ)' },
  'auth.togglePwAria': { en: 'Show or hide password', gu: 'પાસવર્ડ બતાવો અથવા છુપાવો' },
  'auth.pwWeak': { en: 'Weak', gu: 'નબળો' },
  'auth.pwFair': { en: 'Fair', gu: 'સામાન્ય' },
  'auth.pwGood': { en: 'Good', gu: 'સારો' },
  'auth.pwStrong': { en: 'Strong', gu: 'મજબૂત' },
  'auth.consentPrivacy': {
    en: 'I accept the local-first privacy policy — zero bank credentials stored.',
    gu: 'હું ગોપનીયતા નીતિ સ્વીકારું છું — કોઈ બેંક પાસવર્ડ સંગ્રહિત થતો નથી.',
  },
  'auth.consentTerms': {
    en: 'I understand Dhanora (ધનોરા) is a planning tool, not SEBI/RIA financial advice.',
    gu: 'હું સમજું છું કે Dhanora (ધનોરા) આયોજન સાધન છે, નાણાકીય સલાહકાર નથી.',
  },
  'auth.signInBtn': { en: 'Sign In to Workspace', gu: 'ખાતાવહીમાં પ્રવેશ કરો' },
  'auth.createAccountBtn': { en: 'Create Account & Enter Plan', gu: 'ખાતું બનાવી આગળ વધો' },
  'auth.guestDemoBtn': {
    en: 'Just looking? Open Live Sample Family — No Sign-Up',
    gu: 'માત્ર જોવા માંગો છો? સાઇન-અપ વિના નમૂના પરિવાર ખોલો',
  },
  'auth.errInvalidFields': {
    en: 'Enter a valid name, email address, and password (min 6 characters).',
    gu: 'માન્ય નામ, ઇમેઇલ અને ઓછામાં ઓછા 6 અક્ષરનો પાસવર્ડ દાખલ કરો.',
  },
  'auth.errEmailExists': {
    en: 'An account with that email already exists. Try signing in.',
    gu: 'આ ઇમેઇલ પહેલેથી નોંધાયેલ છે. કૃપા કરીને સાઇન ઇન કરો.',
  },
  'auth.errInvalidCreds': {
    en: 'Incorrect email or password.',
    gu: 'ઇમેઇલ અથવા પાસવર્ડ ખોટો છે.',
  },
  'auth.errConsentRequired': {
    en: 'Please accept the privacy and planning terms to create your account.',
    gu: 'ખાતું બનાવવા માટે કૃપા કરીને શરતો અને ગોપનીયતા સ્વીકારો.',
  },

  // Pricing Page
  'price.title': { en: 'Simple, honest family pricing', gu: 'સરળ અને પારદર્શક પરિવાર કિંમતો' },
  'price.subtitle': {
    en: 'Start free forever or unlock 50-year wealth modeling, unlimited members, and advisor tools.',
    gu: 'કાયમ માટે મફત શરૂ કરો અથવા અમર્યાદિત સભ્યો, આગાહી અને સલાહકાર સુવિધાઓ મેળવો.',
  },
  'price.yearlyBtn': { en: 'Yearly (Save ~40%)', gu: 'વાર્ષિક (~40% બચત)' },
  'price.monthlyBtn': { en: 'Monthly', gu: 'માસિક' },
  'price.freeName': { en: 'Free Plan', gu: 'ફ્રી પ્લાન' },
  'price.freeDesc': {
    en: 'Essential income, expense, calculators & nominee pack — free forever.',
    gu: 'આવક, ખર્ચ, કેલ્ક્યુલેટર અને નોમિની સુરક્ષા — કાયમ મફત.',
  },
  'price.plusName': { en: 'Family Plus', gu: 'પરિવાર પ્લસ (Plus)' },
  'price.plusDesc': {
    en: 'Full household OS: unlimited goals, 20-yr SIP simulator, CSV/SQLite sync & safety audits.',
    gu: 'સંપૂર્ણ પરિવાર સુવિધા: અમર્યાદિત લક્ષ્યો, SIP આગાહી અને સંપૂર્ણ રિપોર્ટ્સ.',
  },
  'price.advisorName': { en: 'Advisor Practice', gu: 'સલાહકાર પ્રેક્ટિસ' },
  'price.advisorDesc': {
    en: 'For CAs, RIAs & financial planners managing multiple client households privately.',
    gu: 'CA અને નાણાકીય સલાહકારો માટે ગ્રાહક પરિવારોનું આયોજન.',
  },
  'price.mostPopular': { en: 'Most Popular', gu: 'સૌથી લોકપ્રિય' },
  'price.forever': { en: 'forever', gu: 'કાયમ' },
  'price.perYear': { en: '/ year', gu: '/ વર્ષ' },
  'price.perMonth': { en: '/ month', gu: '/ મહિનો' },
  'price.introInrNote': { en: 'Live test offer (₹1) • Standard rate ₹799/yr', gu: 'લાઇવ ટેસ્ટ ઓફર (₹1) • નિયમિત દર ₹799/વર્ષ' },
  'price.introUsdNote': { en: 'First-year intro rate • Renews at $19/yr', gu: 'પ્રથમ વર્ષ વિશેષ દર • ત્યારબાદ $19/વર્ષ' },
  'price.f1': { en: 'Unlimited daily transactions & budgets', gu: 'અમર્યાદિત દૈનિક વ્યવહારો અને બજેટ' },
  'price.f2': { en: 'All Tax, FIRE & Rent/Buy calculators', gu: 'બધા ટેક્સ, FIRE અને લોન કેલ્ક્યુલેટર' },
  'price.f3': { en: 'Insurance gap & emergency nominee pack', gu: 'વીમા ખામી તપાસ અને નોમિની પેક' },
  'price.f4': { en: 'Up to 4 family members & 3 goals', gu: '4 સુધી પરિવાર સભ્યો અને 3 લક્ષ્યો' },
  'price.f5': { en: 'Full EN / Gujarati bilingual interface', gu: 'સંપૂર્ણ અંગ્રેજી / ગુજરાતી ભાષા સુવિધા' },
  'price.p1': { en: 'Unlimited family profiles, goals & SIP plans', gu: 'અમર્યાદિત સભ્યો, લક્ષ્યો અને SIP' },
  'price.p2': { en: '20-yr compound wealth + 90-day forecast', gu: '20-વર્ષની ચક્રવૃદ્ધિ અને 90-દિવસ આગાહી' },
  'price.p3': { en: 'IndexedDB Receipt Vault + Node SQLite Sync', gu: 'રસીદ તિજોરી અને મલ્ટી-ડિવાઇસ SQLite સિંક' },
  'price.p4': { en: 'Debt Snowball vs Avalanche optimizer', gu: 'લોન સ્નોબોલ વિ. એવલાન્ચ બચત સિમ્યુલેટર' },
  'price.p5': { en: 'Printable statements & full audit history', gu: 'પ્રિન્ટેબલ સ્ટેટમેન્ટ અને ઓડિટ ઇતિહાસ' },
  'price.a1': { en: 'Everything in Family Plus for clients', gu: 'ગ્રાહકો માટે પરિવાર પ્લસની તમામ સુવિધા' },
  'price.a2': { en: 'Strict privacy guard: hides client safety pack', gu: 'કડક ગોપનીયતા: ગ્રાહક કટોકટી નોંધ છુપાયેલી' },
  'price.a3': { en: 'Dedicated Advisor role from Sign In', gu: 'સાઇન ઇન પરથી અલગ સલાહકાર ભૂમિકા' },
  'price.a4': { en: 'Multi-client financial planning workspace', gu: 'બહુ-ગ્રાહક આયોજન અને વિશ્લેષણ' },
  'price.a5': { en: 'Co-branded printable family statements', gu: 'પ્રિન્ટેબલ પરિવાર નાણાકીય અહેવાલો' },
  'price.activePlanBadge': { en: 'Current Active Plan ✓', gu: 'હાલનો સક્રિય પ્લાન ✓' },
  'price.startTrialCta': { en: 'Activate 30-Day Free Plus Trial', gu: '30-દિવસ ફ્રી પ્લસ ટ્રાયલ શરૂ કરો' },
  'price.chooseAdvisorCta': { en: 'Switch to Advisor Pro', gu: 'સલાહકાર પ્રો પસંદ કરો' },
  'price.chooseFreeCta': { en: 'Use Free Tier', gu: 'ફ્રી પ્લાન પસંદ કરો' },
  'price.switchedMsg': { en: 'Activated {tier} plan features.', gu: '{tier} પ્લાન સક્રિય કરવામાં આવ્યો છે.' },
  'price.guaranteeLine': { en: '7-day full refund guarantee • Zero ads, zero spam', gu: '7-દિવસ સંપૂર્ણ રિફંડ ગેરંટી • જાહેરાત મુક્ત' },
  'price.noAutoRenewNote': { en: 'Prepaid subscriptions — no surprise auto-charges', gu: 'કોઈ ઓટો-રિન્યુઅલ ચાર્જ કપાતો નથી' },

  // Calculators & FIRE View
  'calc.title': { en: 'Calculators, Tax Regime & FIRE Planner', gu: 'કેલ્ક્યુલેટર, ટેક્સ વ્યવસ્થા અને FIRE આયોજક' },
  'calc.subtitle': {
    en: 'Evaluate Old vs New Tax Regime, early retirement (FIRE), Rent vs Buy, and Prepay vs Invest.',
    gu: 'જૂનો વિ. નવો ટેક્સ, વહેલી નિવૃત્તિ (FIRE), ભાડું વિ. ખરીદી અને લોન પ્રી-પે નિર્ણય લો.',
  },
  'calc.tabFire': { en: 'FIRE Planner', gu: 'FIRE નિવૃત્તિ' },
  'calc.tabTax': { en: 'Old vs New Tax (FY 26-27)', gu: 'જૂનો વિ. નવો ટેક્સ' },
  'calc.tabRentBuy': { en: 'Rent vs Buy', gu: 'ભાડું વિ. ખરીદી' },
  'calc.tabPrepay': { en: 'Prepay Loan vs Invest', gu: 'લોન પ્રી-પે વિ. રોકાણ' },
  'calc.fireHeading': { en: 'Early Retirement (FIRE) Viability Model', gu: 'વહેલી નિવૃત્તિ (FIRE) સફળતા મૉડલ' },
  'calc.fireDesc': {
    en: 'Models compounding before retirement and inflation-indexed withdrawals plus post-retirement tax afterward.',
    gu: 'નિવૃત્તિ પહેલાની વૃદ્ધિ અને નિવૃત્તિ પછી મોંઘવારી તથા ટેક્સ બાદ બચતની ગણતરી.',
  },
  'calc.fireLastsBadge': { en: 'Corpus lasts to age 90 ✓', gu: 'મૂડી 90 વર્ષ સુધી ચાલશે ✓' },
  'calc.fireRunsOutBadge': { en: 'Runs out around age {age}', gu: 'ઉંમર {age} આસપાસ મૂડી ખૂટી શકે છે' },
  'calc.curAge': { en: 'Current Age', gu: 'હાલની ઉંમર' },
  'calc.retireAge': { en: 'Target Retire Age', gu: 'નિવૃત્તિની ઉંમર' },
  'calc.monthlySpendToday': { en: 'Monthly Expenses (Today)', gu: 'માસિક ખર્ચ (આજનો)' },
  'calc.monthlySave': { en: 'Monthly Investment', gu: 'માસિક રોકાણ' },
  'calc.curCorpus': { en: 'Existing Corpus', gu: 'હાલનું કુલ ભંડોળ' },
  'calc.expectedReturnPct': { en: 'Pre-Retire CAGR %', gu: 'અંદાજિત વળતર %' },
  'calc.inflationPct': { en: 'Inflation %', gu: 'મોંઘવારી દર %' },
  'calc.postRetTaxPct': { en: 'Post-Retire Tax %', gu: 'નિવૃત્તિ પછી ટેક્સ %' },
  'calc.fireTargetNeeded': { en: '25x FIRE Target Corpus', gu: '25x FIRE લક્ષ્ય મૂડી' },
  'calc.fireProjectedAtAge': { en: 'Projected at Age {age}', gu: 'ઉંમર {age} પર અંદાજિત મૂડી' },
  'calc.fireSurplusGap': { en: 'FIRE Surplus / Gap', gu: 'FIRE વધારો / તફાવત' },
  'calc.thAge': { en: 'Age', gu: 'ઉંમર' },
  'calc.thPhase': { en: 'Phase', gu: 'તબક્કો' },
  'calc.thCashflow': { en: 'Annual Flow', gu: 'વાર્ષિક પ્રવાહ' },
  'calc.thEndCorpus': { en: 'Year-End Corpus', gu: 'વર્ષના અંતે મૂડી' },
  'calc.phaseSave': { en: 'Accumulating', gu: 'બચત / રોકાણ' },
  'calc.phaseRetire': { en: 'Retired Drawdown', gu: 'નિવૃત્તિ ઉપાડ' },
  'calc.taxHeading': { en: 'Old vs New Tax Regime (FY 2026-27 India)', gu: 'જૂની વિરુદ્ધ નવી ટેક્સ વ્યવસ્થા (FY 2026-27)' },
  'calc.taxDesc': {
    en: 'Includes ₹75,000 New Regime standard deduction, Section 87A rebate up to ₹12L, and 4% Health & Education Cess.',
    gu: '₹75,000 સ્ટાન્ડર્ડ ડિડક્શન, ₹12 લાખ સુધી 87A રાહત અને 4% સેસ સહિત સચોટ ગણતરી.',
  },
  'calc.taxWinnerNew': { en: 'New Regime wins • Saves {amt}', gu: 'નવી વ્યવસ્થા શ્રેષ્ઠ • {amt} બચત' },
  'calc.taxWinnerOld': { en: 'Old Regime wins • Saves {amt}', gu: 'જૂની વ્યવસ્થા શ્રેષ્ઠ • {amt} બચત' },
  'calc.taxEqual': { en: 'Both regimes nearly equal', gu: 'બંને વ્યવસ્થામાં ટેક્સ લગભગ સરખો' },
  'calc.grossIncome': { en: 'Annual Gross Salary / Income', gu: 'વાર્ષિક કુલ પગાર / આવક' },
  'calc.sec80C': { en: 'Section 80C (PF, ELSS, PPF — Max 1.5L)', gu: 'કલમ 80C (PF, PPF, ELSS — મહત્તમ 1.5L)' },
  'calc.sec80D': { en: 'Section 80D Health Insurance', gu: 'કલમ 80D આરોગ્ય વીમો' },
  'calc.hraEx': { en: 'HRA Exemption', gu: 'ઘરભાડું મુક્તિ (HRA)' },
  'calc.sec24b': { en: 'Home Loan Interest (Sec 24b — Max 2L)', gu: 'હોમ લોન વ્યાજ (24b — મહત્તમ 2L)' },
  'calc.sec80CCD1B': { en: 'Self NPS 80CCD(1B) (Max 50k)', gu: 'NPS 80CCD(1B) (મહત્તમ 50k)' },
  'calc.newRegimeLabel': { en: 'New Tax Regime Total Tax', gu: 'નવી ટેક્સ વ્યવસ્થા કુલ ટેક્સ' },
  'calc.oldRegimeLabel': { en: 'Old Tax Regime Total Tax', gu: 'જૂની ટેક્સ વ્યવસ્થા કુલ ટેક્સ' },
  'calc.taxableLine': {
    en: 'Taxable: {taxable} • Effective rate: {rate}%',
    gu: 'કરપાત્ર આવક: {taxable} • અસરકારક દર: {rate}%',
  },
  'calc.rentBuyHeading': { en: 'Rent vs Buy Long-Term Wealth Comparator', gu: 'ભાડે રહેવું વિરુદ્ધ ઘર ખરીદવું તુલના' },
  'calc.homePrice': { en: 'Home Price', gu: 'મકાનની કિંમત' },
  'calc.downPct': { en: 'Down Payment %', gu: 'ડાઉન પેમેન્ટ %' },
  'calc.loanRatePct': { en: 'Home Loan Rate %', gu: 'હોમ લોન વ્યાજ %' },
  'calc.monthlyRent': { en: 'Monthly Rent', gu: 'માસિક ભાડું' },
  'calc.horizonYrs': { en: 'Stay Horizon (Years)', gu: 'રોકાણ / વસવાટ વર્ષો' },
  'calc.estMonthlyEmi': { en: 'Estimated Monthly EMI', gu: 'અંદાજિત માસિક EMI' },
  'calc.buyNetWealth': { en: 'Projected Equity if Buying', gu: 'ખરીદી દ્વારા અંદાજિત સંપત્તિ' },
  'calc.rentNetWealth': { en: 'Projected Portfolio if Renting', gu: 'ભાડે રહી રોકાણ દ્વારા સંપત્તિ' },
  'calc.buyAheadBy': { en: 'Buying ahead by {amt}', gu: 'ખરીદવું {amt} વધુ ફાયદાકારક' },
  'calc.rentAheadBy': { en: 'Rent + Invest ahead by {amt}', gu: 'ભાડું + રોકાણ {amt} વધુ ફાયદાકારક' },
  'calc.prepayHeading': { en: 'Prepay Loan vs Invest Extra Surplus', gu: 'લોન વહેલી ભરવી વિરુદ્ધ રોકાણ કરવું' },
  'calc.winnerInvest': { en: 'Investing Surplus Wins', gu: 'વધારાનું રોકાણ વધુ ફાયદાકારક' },
  'calc.winnerPrepay': { en: 'Prepaying Loan Wins', gu: 'લોન પ્રી-પેમેન્ટ વધુ ફાયદાકારક' },
  'calc.loanBalance': { en: 'Outstanding Loan', gu: 'બાકી લોન રકમ' },
  'calc.loanApr': { en: 'Loan Interest Rate %', gu: 'લોન વ્યાજ દર %' },
  'calc.remMonths': { en: 'Remaining Months', gu: 'બાકી મહિના' },
  'calc.extraSurplus': { en: 'Monthly Extra Surplus', gu: 'માસિક વધારાની બચત' },
  'calc.investCagr': { en: 'Expected Invest CAGR %', gu: 'અંદાજિત રોકાણ વળતર %' },
  'calc.interestSavedPrepay': { en: 'Loan Interest Saved by Prepay', gu: 'પ્રી-પેમેન્ટથી બચતું વ્યાજ' },
  'calc.monthsTrimmed': { en: '{m} months trimmed off loan', gu: 'લોનના {m} મહિના ઘટશે' },
  'calc.postTaxInvestGains': { en: 'Net Post-Tax Invest Gains', gu: 'ટેક્સ બાદ ચોખ્ખો રોકાણ નફો' },
  'calc.netAdvantage': { en: 'Net Financial Edge', gu: 'ચોખ્ખો નાણાકીય ફાયદો' },

  // Insurance & Safety Pack View
  'safe.title': {
    en: 'Insurance Adequacy, Nominee Audit & Emergency Pack',
    gu: 'વીમા કવચ તપાસ, નોમિની ઓડિટ અને કટોકટી માર્ગદર્શિકા',
  },
  'safe.subtitle': {
    en: 'Measure term & health cover gaps, audit missing nominees, and keep a private printable family readiness sheet.',
    gu: 'ટર્મ/આરોગ્ય વીમાની જરૂરિયાત, ખૂટતા નોમિની તપાસો અને પરિવાર માટે સુરક્ષિત માર્ગદર્શિકા સાચવો.',
  },
  'safe.printPackBtn': { en: 'Print Emergency Pack', gu: 'કટોકટી પેક પ્રિન્ટ કરો' },
  'safe.termNeeded': { en: 'Recommended Term Cover', gu: 'જરૂરી ટર્મ વીમા કવચ' },
  'safe.supportYearsLabel': { en: 'Support: {y} yrs', gu: 'સહાય સમય: {y} વર્ષ' },
  'safe.termHeld': { en: 'Current Life Cover', gu: 'હાલનું જીવન વીમા કવચ' },
  'safe.protectionGap': { en: 'Life Protection Gap', gu: 'વીમા સુરક્ષા તફાવત' },
  'safe.fullyCovered': { en: 'Fully Covered ✓', gu: 'સંપૂર્ણ સુરક્ષિત ✓' },
  'safe.healthHeld': { en: 'Total Health Cover', gu: 'કુલ આરોગ્ય વીમો' },
  'safe.nomineeAuditTitle': { en: 'Nominee Completeness Audit', gu: 'નોમિની પૂર્ણતા તપાસ' },
  'safe.allNomineesSet': {
    en: 'All eligible accounts & policies have assigned nominees.',
    gu: 'તમામ ખાતાઓ અને પૉલિસીઓમાં નોમિની નોંધાયેલા છે.',
  },
  'safe.missingNomineeLabel': { en: 'Missing Nominee', gu: 'નોમિની બાકી છે' },
  'safe.nomineePlaceholder': { en: 'Nominee full name', gu: 'નોમિનીનું પૂરું નામ' },
  'safe.assignNomineeBtn': { en: 'Assign Nominee', gu: 'નોમિની ઉમેરો' },
  'safe.policiesHeading': { en: 'Household Insurance Policies', gu: 'પરિવારની વીમા પૉલિસીઓ' },
  'safe.nomineeTag': { en: 'Nominee: {name}', gu: 'નોમિની: {name}' },
  'safe.coverPremiumLine': {
    en: 'Cover {cover} • {prem}/yr • Renews {date}',
    gu: 'કવચ {cover} • {prem}/વર્ષ • રિન્યુ {date}',
  },
  'safe.deletePolicyAria': { en: 'Delete policy {name}', gu: '{name} પૉલિસી દૂર કરો' },
  'safe.polNamePlaceholder': { en: 'Policy Name', gu: 'પૉલિસીનું નામ' },
  'safe.insurerPlaceholder': { en: 'Insurer (e.g. HDFC / LIC)', gu: 'કંપની (દા.ત. LIC / HDFC)' },
  'safe.coverPlaceholder': { en: 'Cover Amount', gu: 'વીમા કવચ રકમ' },
  'safe.premPlaceholder': { en: 'Annual Premium', gu: 'વાર્ષિક પ્રીમિયમ' },
  'safe.addPolicyBtn': { en: 'Add Policy', gu: 'પૉલિસી ઉમેરો' },
  'safe.emergencyHeading': {
    en: '"In Case Something Happens to Me" Family Pack',
    gu: '"મારી ગેરહાજરીમાં પરિવાર માટે" કટોકટી માર્ગદર્શિકા',
  },
  'safe.neverPasswordsGuard': {
    en: 'Privacy guard: Never write PINs, passwords, CVVs, or OTPs here — only document locations & contacts.',
    gu: 'ગોપનીયતા નિયમ: અહીં ક્યારેય પાસવર્ડ, PIN, CVV કે OTP લખશો નહીં — માત્ર દસ્તાવેજોનું સ્થાન અને સંપર્કો નોંધો.',
  },
  'safe.errNoPasswords': {
    en: 'Blocked: please remove password/PIN/OTP references before saving.',
    gu: 'અટકાવ્યું: કૃપા કરીને સાચવતા પહેલા પાસવર્ડ/PIN/OTP સંદર્ભો દૂર કરો.',
  },
  'safe.willLabel': { en: 'Will & Legal Folder Location', gu: 'વિલ અને કાનૂની ફાઇલનું સ્થાન' },
  'safe.lockerLabel': { en: 'Bank Locker & Key Details', gu: 'બેંક લોકર અને ચાવીની વિગત' },
  'safe.advisorLabel': { en: 'Trusted CA / Family Contact', gu: 'વિશ્વાસુ CA / પરિવાર સંપર્ક' },
  'safe.notesLabel': { en: 'Nominee & Claim Instructions', gu: 'નોમિની અને ક્લેઇમ સૂચનાઓ' },
  'safe.saveEmergencyBtn': { en: 'Save Emergency Pack', gu: 'કટોકટી માર્ગદર્શિકા સાચવો' },

  // Invites, Billing Checkout, Entitlements & Legal Compliance (EN + GU)
  'auth.inviteCodeLabel': {
    en: 'Family Invite Code (Optional)',
    gu: 'પરિવાર આમંત્રણ કોડ (વૈકલ્પિક)',
  },
  'auth.inviteCodePlaceholder': {
    en: 'Paste invite code if joining an existing family',
    gu: 'જો પરિવારમાં જોડાતા હો તો આમંત્રણ કોડ લખો',
  },
  'auth.inviteJoiningBanner': {
    en: 'Joining "{household}" as {role} — role is locked by your invite link.',
    gu: '"{household}" પરિવારમાં {role} તરીકે જોડાઈ રહ્યા છો — ભૂમિકા આમંત્રણ દ્વારા નક્કી છે.',
  },
  'auth.currencyLabel': { en: 'Preferred Base Currency', gu: 'મૂળ ચલણ પસંદગી' },
  'auth.errInvalidInvite': {
    en: 'This family invite link is invalid, already used, or expired.',
    gu: 'આ પરિવાર આમંત્રણ કોડ અમાન્ય છે, વપરાઈ ગયો છે અથવા સમય સમાપ્ત થયો છે.',
  },
  'fam.inviteHeading': { en: 'Family & Advisor Invite Links', gu: 'પરિવાર અને સલાહકાર આમંત્રણ લિંક' },
  'fam.inviteDesc': {
    en: 'Generate a single-use 72-hour invite code so Partners, Dependents, or CAs join your encrypted household directly.',
    gu: 'ભાગીદાર, બાળકો કે સલાહકારને તમારા સુરક્ષિત પરિવાર ખાતામાં જોડવા માટે 72-કલાકની સિંગલ-યુઝ લિંક બનાવો.',
  },
  'fam.createInviteBtn': { en: 'Create Invite Link', gu: 'આમંત્રણ લિંક બનાવો' },
  'fam.inviteEmailPlaceholder': {
    en: 'Optional email lock (any email if blank)',
    gu: 'વૈકલ્પિક ઇમેઇલ (ખાલી હોય તો ગમે તે)',
  },
  'fam.inviteCopied': { en: 'Invite link copied to clipboard.', gu: 'આમંત્રણ લિંક કોપી થઈ ગઈ છે.' },
  'fam.inviteLocalNote': {
    en: 'Local offline mode: sign in on this server with `/api/invites` enabled for cross-device invites.',
    gu: 'ઓફલાઇન મોડ: અન્ય ડિવાઇસ પર આમંત્રણ વાપરવા સર્વર સિંક ચાલુ રાખો.',
  },
  'fam.inviteUsedBadge': { en: 'Accepted', gu: 'સ્વીકારાયેલ' },
  'fam.inviteActiveBadge': { en: 'Active', gu: 'સક્રિય' },

  'price.checkoutPayBtn': { en: 'Pay & Activate Plan', gu: 'ચુકવણી કરી પ્લાન ચાલુ કરો' },
  'price.gstLabel': { en: 'Optional GSTIN (for India GST Invoice)', gu: 'વૈકલ્પિક GSTIN (ભારતીય ટેક્સ ઇન્વોઇસ માટે)' },
  'price.sandboxBadge': {
    en: 'Sandbox Test Checkout • Simulated Razorpay/Stripe settlement until live keys are configured',
    gu: 'સેન્ડબોક્સ પરીક્ષણ • લાઇવ કી વિના ચુકવણી પ્રક્રિયાની ચકાસણી',
  },
  'price.sandboxConfirmBtn': { en: 'Complete Test Payment & Generate Invoice', gu: 'પરીક્ષણ ચુકવણી પૂર્ણ કરો' },
  'price.cancelCheckoutBtn': { en: 'Cancel', gu: 'રદ કરો' },
  'price.invoicesHeading': { en: 'Billing History & GST Invoices', gu: 'બિલિંગ ઇતિહાસ અને GST ઇન્વોઇસ' },
  'price.noInvoices': {
    en: 'No paid invoices yet. Subscriptions and GST tax receipts will appear here after checkout.',
    gu: 'હજી સુધી કોઈ ઇન્વોઇસ નથી. સબ્સ્ક્રિપ્શન ખરીદી પછી અહીં રસીદો દેખાશે.',
  },
  'price.openPaymentFailed': {
    en: 'Could not start payment checkout. Check server connection.',
    gu: 'પેમેન્ટ ચેકઆઉટ શરૂ થઈ શક્યું નહીં. કૃપા કરીને ફરી પ્રયાસ કરો.',
  },
  'price.errKeysMissing': {
    en: 'Payment keys are not configured on the server yet. Add RAZORPAY_KEY_ID & RAZORPAY_KEY_SECRET in Cloudflare environment variables.',
    gu: 'સર્વર પર પેમેન્ટ કી સેટ નથી. Cloudflare માં RAZORPAY_KEY_ID અને RAZORPAY_KEY_SECRET ઉમેરો.',
  },
  'price.errDbMissing': {
    en: 'Cloud database binding (DB) is not configured yet in Cloudflare Pages Settings -> Bindings.',
    gu: 'Cloudflare Pages Settings -> Bindings માં DB ડેટાબેઝ બાઇન્ડિંગ હજી ઉમેરેલ નથી.',
  },
  'price.errAuthRequired': {
    en: 'Please sign out and sign back in with your email to link your cloud billing session.',
    gu: 'ક્લાઉડ બિલિંગ સત્ર જોડવા માટે કૃપા કરીને સાઇન આઉટ કરી ફરી સાઇન ઇન કરો.',
  },
  'price.errTrialUsed': {
    en: 'Your 30-day free Plus trial has already been used. Pay below to activate your plan.',
    gu: 'તમારો 30-દિવસનો ફ્રી ટ્રાયલ વપરાઈ ગયો છે. પ્લાન ચાલુ કરવા નીચે ચુકવણી કરો.',
  },

  'ent.goalLimitReached': {
    en: 'Free tier supports up to {max} goals. Upgrade to Family Plus for unlimited goals.',
    gu: 'ફ્રી પ્લાનમાં {max} સુધી લક્ષ્યો બનાવી શકાય છે. અમર્યાદિત લક્ષ્યો માટે પરિવાર પ્લસ પસંદ કરો.',
  },
  'ent.memberLimitReached': {
    en: 'Free tier supports up to {max} family profiles. Upgrade to Family Plus for unlimited profiles.',
    gu: 'ફ્રી પ્લાનમાં {max} સુધી સભ્યો ઉમેરી શકાય છે. અમર્યાદિત સભ્યો માટે પરિવાર પ્લસ લો.',
  },
  'ent.upgradeBtn': { en: 'View Plans', gu: 'પ્લાન જુઓ' },

  'set.dangerDeleteHeading': {
    en: 'Delete Account & Household Permanently',
    gu: 'ખાતું અને પરિવારનો ડેટા કાયમી દૂર કરો',
  },
  'set.dangerDeleteDesc': {
    en: 'Permanently erases your user account, SQLite snapshots, uploaded receipts, and local vault on this device.',
    gu: 'તમારું ખાતું, SQLite બેકઅપ, રસીદો અને સ્થાનિક ડેટા કાયમી ધોરણે કાઢી નાખવામાં આવશે.',
  },
  'set.deleteAccountBtn': { en: 'Delete Account & Household', gu: 'ખાતું કાયમી કાઢી નાખો' },

  'legal.navPrivacy': { en: 'Privacy Policy', gu: 'ગોપનીયતા નીતિ' },
  'legal.navTerms': { en: 'Terms of Service', gu: 'સેવાની શરતો' },
  'legal.navRefund': { en: 'Refund & Cancellation', gu: 'રિફંડ અને રદ નીતિ' },
  'legal.navContact': { en: 'Support & Contact', gu: 'સપોર્ટ અને સંપર્ક' },
  'legal.lastUpdated': {
    en: 'Effective date: May 16, 2026 · Last updated: November 2026',
    gu: 'અમલી તારીખ: 16 મે, 2026 · અદ્યતન: નવેમ્બર 2026',
  },
  'legal.badge': { en: 'Dhanora (ધનોરા) Legal & Trust', gu: 'Dhanora (ધનોરા) કાયદાકીય અને વિશ્વાસ' },
  'legal.tocLabel': { en: 'Jump to section', gu: 'વિભાગ પર જાઓ' },
  'legal.contactDirectEmail': { en: 'Email Support Desk', gu: 'સપોર્ટ ઇમેઇલ મોકલો' },
  'legal.privacyBody1': {
    en: 'Dhanora (ધનોરા) stores no banking logins, netbanking passwords, PINs, or OTPs. Your family ledger lives locally in IndexedDB and optionally syncs end-to-server into your isolated SQLite household partition protected by HttpOnly sessions and PBKDF2-SHA256 (210,000-iteration) credentials.',
    gu: 'Dhanora (ધનોરા) ક્યારેય તમારા બેંક લોગિન, પાસવર્ડ, PIN કે OTP સંગ્રહિત કરતું નથી. તમારો ડેટા સ્થાનિક IndexedDB અને અલગ સુરક્ષિત SQLite પરિવાર ખાતામાં સુરક્ષિત રહે છે.',
  },
  'legal.privacyBody2': {
    en: 'You own 100% of your financial records: export full JSON/CSV archives anytime or permanently delete your account & household from Settings (Indian DPDP & GDPR aligned).',
    gu: 'તમારા ડેટા પર તમારો સંપૂર્ણ અધિકાર છે: ગમે ત્યારે JSON/CSV નિકાસ કરો અથવા સેટિંગ્સમાંથી ખાતું કાયમી ધોરણે કાઢી નાખો.',
  },
  'legal.termsBody1': {
    en: 'Dhanora (ધનોરા) is household budgeting, wealth tracking, and decision-calculator software. Calculations (FIRE, Old vs New Tax Regime, Rent vs Buy, Prepay vs Invest) are educational estimates — not SEBI-registered investment, legal, or tax advisory services.',
    gu: 'Dhanora (ધનોરા) એ પરિવારના બજેટ, સંપત્તિ ટ્રેકિંગ અને નાણાકીય ગણતરીનું સોફ્ટવેર છે. તમામ કેલ્ક્યુલેટર શૈક્ષણિક અંદાજ માટે છે, રોકાણ કે કાયદાકીય સલાહ નથી.',
  },
  'legal.termsBody2': {
    en: 'Household Admins control invited Partner, Dependent, and Advisor accounts within their workspace. Roles are tied strictly to authenticated credentials.',
    gu: 'પરિવાર એડમિન આમંત્રિત સભ્યો અને સલાહકારોની મર્યાદા નિયંત્રિત કરે છે. દરેક ભૂમિકા લોગિન ખાતા સાથે સુરક્ષિત જોડાયેલી છે.',
  },
  'legal.refundBody1': {
    en: 'We offer a no-questions-asked 7-day full refund on every paid Family Plus and Advisor Practice purchase. Prepaid renewals never auto-charge without explicit customer checkout.',
    gu: 'દરેક પેઇડ પ્લાન પર 7 દિવસની 100% રિફંડ ગેરંટી મળે છે. પૂર્વ મંજૂરી વિના ઓટો-ચાર્જ કપાતો નથી.',
  },
  'legal.refundBody2': {
    en: 'To cancel or request a refund within 7 days, contact support with your payment reference ID or invoice number — refunds settle in 5–7 business days via Razorpay/Stripe.',
    gu: 'રિફંડ અથવા રદ કરવા માટે ઇન્વોઇસ નંબર સાથે સપોર્ટ પર સંપર્ક કરો — 5 થી 7 કામકાજના દિવસોમાં રકમ પરત મળશે.',
  },
  'legal.contactBody1': {
    en: 'Support & Grievance Desk: Email shalinpatel1102@gmail.com • Phone +91 8160982125 • Operating Address: Gujarat, India - 383215 • Hours: Mon–Sat, 10:00 AM – 6:30 PM IST (Response within 24 business hours).',
    gu: 'સપોર્ટ અને ફરિયાદ નિવારણ: ઇમેઇલ shalinpatel1102@gmail.com • ફોન +91 8160982125 • સરનામું: ગુજરાત, ભારત - 383215 • સમય: સોમ–શનિ, સવારે 10:00 થી સાંજે 6:30 IST (24 કલાકમાં જવાબ).',
  },
  'legal.contactBody2': {
    en: 'For GST billing corrections, enterprise advisor seats, or DPDP data deletion requests, email directly from your registered household owner address.',
    gu: 'GST ઇન્વોઇસ સુધારા, સલાહકાર પ્લાન અથવા ડેટા દૂર કરવાની વિનંતી માટે તમારા રજિસ્ટર્ડ ઇમેઇલ પરથી મેઇલ કરો.',
  },
  // Canva/ChatGPT Auth Overhaul, Hero Preview, Personas, Pricing Matrix, Grouped Nav & Onboarding
  'auth.pendingUpgradeBanner': {
    en: 'Creating your free account first — next stop: {plan} activation & checkout.',
    gu: 'પહેલા તમારું મફત ખાતું બનશે — ત્યારબાદ {plan} ચેકઆઉટ ખુલશે.',
  },
  'auth.advancedOptionsToggle': {
    en: 'Joining with an Invite Code or as Partner / Advisor?',
    gu: 'આમંત્રણ કોડ સાથે કે ભાગીદાર / સલાહકાર તરીકે જોડાઓ છો?',
  },
  'auth.demoDrawerToggle': {
    en: 'Explore Demo Roles (4 Personas)',
    gu: 'ડેમો ભૂમિકાઓ જુઓ (4 નમૂના ખાતા)',
  },
  'auth.trustCard1Title': { en: 'Zero Bank Passwords', gu: 'બેંક પાસવર્ડ વિના' },
  'auth.trustCard1Desc': {
    en: 'Never asks for netbanking logins or OTPs. Own your CSV/JSON data forever.',
    gu: 'ક્યારેય નેટબેંકિંગ પાસવર્ડ કે OTP માંગતું નથી. સંપૂર્ણ CSV/JSON માલિકી.',
  },
  'auth.trustCard2Title': { en: 'Isolated Household Vault', gu: 'અલગ પરિવાર તિજોરી' },
  'auth.trustCard2Desc': {
    en: 'PBKDF2-SHA256 adaptive password hashing + HttpOnly sessions keep every family completely separate.',
    gu: 'PBKDF2-SHA256 લોગિન અને અલગ ક્લાઉડ ડેટાબેઝ સુરક્ષા.',
  },
  'auth.trustCard3Title': { en: 'Role-Scoped Privacy', gu: 'ભૂમિકા મુજબ ગોપનીયતા' },
  'auth.trustCard3Desc': {
    en: 'Dependents only see allowances; Advisors never see private emergency notes.',
    gu: 'આશ્રિતો માત્ર ખિસ્સાખર્ચ જુએ; સલાહકાર ખાનગી કટોકટી નોંધ જોઈ શકે નહીં.',
  },

  'pub.previewTab1': { en: 'Family Pulse', gu: 'પરિવાર પલ્સ' },
  'pub.previewTab2': { en: 'SIP & FIRE', gu: 'SIP અને FIRE' },
  'pub.previewTab3': { en: 'Nominee Shield', gu: 'નોમિની સુરક્ષા' },
  'pub.previewNetWorth': { en: 'Household Net Worth', gu: 'પરિવારની કુલ સંપત્તિ' },
  'pub.previewSurplus': { en: 'Monthly Surplus', gu: 'માસિક બચત' },
  'pub.previewAllocTitle': { en: '50 / 30 / 20 Cashflow Allocation', gu: '50 / 30 / 20 ખર્ચ વિભાજન' },
  'pub.previewAllocNeeds': { en: 'Needs 46%', gu: 'જરૂરિયાત 46%' },
  'pub.previewAllocWants': { en: 'Wants 22%', gu: 'શોખ 22%' },
  'pub.previewAllocSave': { en: 'Invested 32%', gu: 'રોકાણ 32%' },
  'pub.previewSipTarget': { en: '20-Yr Step-Up SIP Corpus', gu: '20-વર્ષ SIP અંદાજિત ભંડોળ' },
  'pub.previewFireReady': { en: 'FIRE Viable to Age 90 ✓', gu: '90 વર્ષ સુધી FIRE સલામત ✓' },
  'pub.previewShieldTitle': { en: 'Term Cover & Nominee Readiness', gu: 'ટર્મ વીમો અને નોમિની તૈયારી' },
  'pub.previewShieldCovered': { en: '100% Insured ✓', gu: '100% સુરક્ષિત ✓' },
  'pub.personasTitle': {
    en: 'Designed for how modern Indian families actually manage money',
    gu: 'આધુનિક ભારતીય પરિવારો માટે ખાસ બનાવેલ વ્યવસ્થા',
  },
  'pub.personasSub': {
    en: 'Switch cleanly from a young couple budget to joint family wealth and CA collaboration.',
    gu: 'દંપતી બજેટથી લઈને સંયુક્ત પરિવાર અને CA સહયોગ સુધી સરળ વ્યવસ્થા.',
  },
  'pub.persona1Title': { en: 'Couples & Young Earners', gu: 'દંપતી અને યુવા કમાનાર' },
  'pub.persona1Desc': {
    en: 'Track shared rent, groceries, and 1-click IOU splits without messy spreadsheets.',
    gu: 'ભાડું, કરિયાણું અને સરળ હિસાબ ભાગલા કોઈ ગૂંચવણ વિના રાખો.',
  },
  'pub.persona2Title': { en: 'Joint Families & Parents', gu: 'સંયુક્ત પરિવાર અને માતા-પિતા' },
  'pub.persona2Desc': {
    en: 'Give children a scoped allowance view while protecting household salaries & nominee packs.',
    gu: 'બાળકોને મર્યાદિત ખિસ્સાખર્ચ દૃશ્ય અને મોટેરાં માટે સંપૂર્ણ ગોપનીયતા.',
  },
  'pub.persona3Title': { en: 'Dual-Currency & NRIs', gu: 'NRI અને બહુ-ચલણ પરિવાર' },
  'pub.persona3Desc': {
    en: 'Log expenses in INR, USD, EUR, GBP, or AED with instant household base-currency rollover.',
    gu: 'INR, USD, EUR કે AED માં વ્યવહાર નોંધો અને એક જ ચલણમાં કુલ હિસાબ જુઓ.',
  },
  'pub.persona4Title': { en: 'CAs & Financial Planners', gu: 'CA અને નાણાકીય સલાહકાર' },
  'pub.persona4Desc': {
    en: 'Join client households via invite link with automatic privacy redaction of personal PINs & notes.',
    gu: 'આમંત્રણ લિંકથી ગ્રાહક ખાતામાં જોડાઓ — ખાનગી PIN અને નોંધો હંમેશા સુરક્ષિત.',
  },
  'pub.secBannerTitle': {
    en: 'Privacy-first architecture — without bank scraping risks',
    gu: 'બેંક પાસવર્ડ વગરની સુરક્ષિત રચના',
  },
  'pub.sec1': {
    en: 'Receipts save privately on your device & sync only with your invited family phones and laptops',
    gu: 'રસીદો તમારા ઉપકરણ પર ખાનગી રહે છે અને ફક્ત આમંત્રિત પરિવાર ફોન-લેપટોપ સાથે જ સિંક થાય છે',
  },
  'pub.sec2': {
    en: 'Adaptive password protection, PIN lock & secure sign-in sessions',
    gu: 'મજબૂત પાસવર્ડ સુરક્ષા, PIN લૉક અને સુરક્ષિત સત્રો',
  },
  'pub.sec3': {
    en: '1-click full JSON/CSV archive export & permanent delete anytime',
    gu: 'ગમે ત્યારે સંપૂર્ણ JSON/CSV નિકાસ અને કાયમી ડેટા દૂર કરવાની સુવિધા',
  },

  'price.matrixTitle': { en: 'Compare plans side by side', gu: 'પ્લાનની વિગતવાર સરખામણી' },
  'price.colFeature': { en: 'Capability', gu: 'સુવિધા' },
  'price.unlimited': { en: 'Unlimited', gu: 'અમર્યાદિત' },
  'price.upTo3Goals': { en: 'Up to 3', gu: '3 સુધી' },
  'price.upTo4Members': { en: 'Up to 4', gu: '4 સુધી' },
  'price.included': { en: 'Included', gu: 'સામેલ' },
  'price.ownerOnly': { en: 'Single Household', gu: 'એક પરિવાર' },
  'price.isolatedAdvisor': { en: 'Advisor Privacy Guard ✓', gu: 'સલાહકાર ગોપનીયતા ✓' },
  'price.rowTx': { en: 'Daily Transactions & Rollover Budgets', gu: 'દૈનિક વ્યવહાર અને બજેટ' },
  'price.rowGoals': { en: 'Savings Goals & Milestones', gu: 'બચત લક્ષ્યો' },
  'price.rowMembers': { en: 'Family Profiles & Invite Links', gu: 'પરિવાર સભ્યો અને આમંત્રણ' },
  'price.rowCalcs': { en: 'FIRE, Old vs New Tax & Rent/Buy Tools', gu: 'FIRE, ટેક્સ અને લોન કેલ્ક્યુલેટર' },
  'price.rowVault': { en: 'Encrypted Receipt Vault & Cloud Sync', gu: 'રસીદ તિજોરી અને ક્લાઉડ સિંક' },
  'price.rowDebt': { en: '20-Yr SIP Simulator & Debt Optimizer', gu: '20-વર્ષ SIP અને લોન ઓપ્ટિમાઇઝર' },
  'price.rowAdvisor': { en: 'Advisor Role Redaction & GST Invoices', gu: 'સલાહકાર ભૂમિકા અને GST ઇન્વોઇસ' },
  'price.razorpayBadge': {
    en: 'Secured by Razorpay · UPI, RuPay, Visa, Mastercard & Netbanking',
    gu: 'Razorpay દ્વારા સુરક્ષિત · UPI, કાર્ડ્સ અને નેટબેંકિંગ',
  },

  'nav.groupMoney': { en: 'Money & Cashflow', gu: 'રોકડ અને બજેટ' },
  'nav.groupWealth': { en: 'Wealth & Shield', gu: 'સંપત્તિ અને સુરક્ષા' },
  'nav.groupTools': { en: 'Planning Tools', gu: 'આયોજન સાધનો' },
  'nav.groupWorkspace': { en: 'Household & Plan', gu: 'પરિવાર અને પ્લાન' },
  'layout.upgradeShort': { en: 'Upgrade', gu: 'અપગ્રેડ' },
  'layout.mobileMore': { en: 'More', gu: 'વધુ' },

  'onb.modalTitle': {
    en: 'Pick a starter setup (30 seconds)',
    gu: 'શરૂઆતનો નમૂનો પસંદ કરો (30 સેકન્ડ)',
  },
  'onb.modalSub': {
    en: 'Just like Canva templates — start with pre-built Indian budgets & goals, or choose a clean blank slate.',
    gu: 'તૈયાર ભારતીય બજેટ અને લક્ષ્યો સાથે શરૂ કરો અથવા એકદમ ખાલી ખાતાવહી પસંદ કરો.',
  },
  'onb.tplSalariedTitle': { en: 'Indian Salaried Family', gu: 'નોકરિયાત ભારતીય પરિવાર' },
  'onb.tplSalariedDesc': {
    en: 'Salary inflow, rent/grocery envelopes, Nifty SIP goal, emergency fund & term insurance starter.',
    gu: 'પગાર આવક, ઘરભાડું/કરિયાણું, SIP લક્ષ્ય, કટોકટી ભંડોળ અને ટર્મ વીમો.',
  },
  'onb.tplCoupleTitle': { en: 'Dual-Income Couple', gu: 'બંને કમાતા દંપતી' },
  'onb.tplCoupleDesc': {
    en: '2 earners, shared household split, dining & travel envelopes plus wealth compounding goals.',
    gu: '2 કમાતા સભ્યો, સહિયારો ઘરખર્ચ ભાગલો અને બચત લક્ષ્યો.',
  },
  'onb.tplStudentTitle': { en: 'Student / Freelancer', gu: 'વિદ્યાર્થી / ફ્રીલાન્સર' },
  'onb.tplStudentDesc': {
    en: 'Client/allowance income, hostel/living budget, and tax-saving emergency goal.',
    gu: 'આવક/ખિસ્સાખર્ચ, રોજિંદું બજેટ અને કટોકટી બચત લક્ષ્ય.',
  },
  'onb.tplBlankTitle': { en: 'Start Blank Slate', gu: 'ખાલી ખાતાવહીથી શરૂ કરો' },
  'onb.tplBlankDesc': {
    en: 'Zero sample entries — enter every account and rupee manually from scratch.',
    gu: 'કોઈ નમૂના એન્ટ્રી નહીં — બધું જાતે શરૂઆતથી ઉમેરો.',
  },
  'onb.applyBtn': { en: 'Use Template', gu: 'આ નમૂનો વાપરો' },
  'onb.useStarterBannerBtn': { en: 'Browse Starter Templates', gu: 'તૈયાર નમૂના જુઓ' },
  'onb.shieldTitle': { en: '4-Step Family Financial Shield', gu: '4-પગલાં પરિવાર સુરક્ષા તપાસ' },
  'onb.shieldProgress': { en: '{done} of 4 complete', gu: '4 માંથી {done} પૂર્ણ' },
  'onb.step1': { en: 'Set opening bank balance', gu: 'બેંક ખાતાની શરૂઆતની રકમ ઉમેરો' },
  'onb.step2': { en: 'Log first income or expense', gu: 'પ્રથમ આવક કે ખર્ચ નોંધો' },
  'onb.step3': { en: 'Create 1 goal or monthly SIP', gu: '1 બચત લક્ષ્ય કે SIP ઉમેરો' },
  'onb.step4': { en: 'Assign nominee & review Safety Pack', gu: 'નોમિની અને વીમા સુરક્ષા ઉમેરો' },
  'onb.dismiss': { en: 'Hide checklist', gu: 'સૂચિ છુપાવો' },

  // Plan B: Password Recovery, Promo Codes & Feedback Box
  'auth.forgotPwLink': { en: 'Forgot password?', gu: 'પાસવર્ડ ભૂલી ગયા?' },
  'auth.forgotTitle': { en: 'Reset your household password', gu: 'પાસવર્ડ રીસેટ કરો' },
  'auth.forgotSub': {
    en: 'Enter your registered email and we will send a 30-minute single-use reset link.',
    gu: 'તમારો રજિસ્ટર્ડ ઇમેઇલ દાખલ કરો — અમે 30 મિનિટની રીસેટ લિંક મોકલીશું.',
  },
  'auth.sendResetBtn': { en: 'Send Reset Link', gu: 'રીસેટ લિંક મોકલો' },
  'auth.resetSentMsg': {
    en: 'If an account matches that email, a password reset link is on the way.',
    gu: 'જો આ ઇમેઇલ નોંધાયેલ હશે, તો રીસેટ લિંક મોકલી દેવામાં આવી છે.',
  },
  'auth.resetNoEmailNote': {
    en: 'Reset email requires cloud DB & email config. Paste a reset token below if you received one, or contact support.',
    gu: 'ઇમેઇલ રીસેટ માટે ક્લાઉડ સેવા જરૂરી છે. ટોકન મળ્યું હોય તો નીચે દાખલ કરો અથવા સપોર્ટનો સંપર્ક કરો.',
  },
  'auth.haveTokenBtn': { en: 'Already have a reset token?', gu: 'પહેલેથી રીસેટ ટોકન છે?' },
  'auth.resetTokenLabel': { en: 'Reset Token', gu: 'રીસેટ ટોકન' },
  'auth.newPwLabel': { en: 'New Password', gu: 'નવો પાસવર્ડ' },
  'auth.updatePwBtn': { en: 'Save New Password', gu: 'નવો પાસવર્ડ સાચવો' },
  'auth.pwUpdatedMsg': {
    en: 'Password updated cleanly! Sign in with your new password.',
    gu: 'પાસવર્ડ બદલાઈ ગયો છે! હવે નવા પાસવર્ડથી સાઇન ઇન કરો.',
  },
  'auth.errResetInvalid': {
    en: 'Reset link or token is invalid or expired. Request a fresh one.',
    gu: 'રીસેટ ટોકન અમાન્ય કે સમયસીમા સમાપ્ત છે. ફરી વિનંતી કરો.',
  },
  'auth.backToSignIn': { en: 'Back to Sign In', gu: 'સાઇન ઇન પર પાછા' },

  'price.promoLabel': { en: 'Promo / Coupon Code', gu: 'પ્રોમો / કૂપન કોડ' },
  'price.promoPlaceholder': { en: 'e.g. STUDENT50 or EARLY30', gu: 'દા.ત. STUDENT50' },
  'price.promoApplyBtn': { en: 'Apply', gu: 'લાગુ કરો' },
  'price.promoApplied': { en: '{code} applied ({pct}% off)', gu: '{code} લાગુ થયું ({pct}% છૂટ)' },
  'price.promoInvalid': {
    en: 'Invalid promo code. Try STUDENT50, EARLY30, or FAMILY20.',
    gu: 'અમાન્ય કૂપન કોડ. STUDENT50 અથવા EARLY30 અજમાવો.',
  },
  'price.promoRemove': { en: 'Remove', gu: 'દૂર કરો' },

  'fb.openBtn': { en: 'Feedback & Support', gu: 'પ્રતિભાવ અને સપોર્ટ' },
  'fb.title': { en: 'Send Feedback or Report Issue', gu: 'પ્રતિભાવ કે સમસ્યા મોકલો' },
  'fb.sub': {
    en: 'Goes directly to the Dhanora (ધનોરા) team inbox & database.',
    gu: 'તમારો સંદેશ સીધો Dhanora (ધનોરા) ટીમને મળે છે.',
  },
  'fb.catLabel': { en: 'Topic', gu: 'વિષય' },
  'fb.catBug': { en: 'Bug / Error', gu: 'ભૂલ / સમસ્યા' },
  'fb.catFeature': { en: 'Feature Request', gu: 'નવી સુવિધા સૂચન' },
  'fb.catBilling': { en: 'Billing / Refund', gu: 'બિલિંગ / રિફંડ' },
  'fb.catGeneral': { en: 'General Question', gu: 'સામાન્ય પ્રશ્ન' },
  'fb.msgPlaceholder': {
    en: 'Describe what worked well, any bug you saw, or a feature you want next...',
    gu: 'તમારો અનુભવ, કોઈ ભૂલ અથવા નવી સુવિધા વિશે લખો...',
  },
  'fb.submitBtn': { en: 'Send Feedback', gu: 'સંદેશ મોકલો' },
  'fb.sentToast': { en: 'Thanks! Your feedback has been saved.', gu: 'આભાર! તમારો પ્રતિભાવ મળી ગયો છે.' },
  'fb.errShort': { en: 'Please write at least a short message first.', gu: 'કૃપા કરીને થોડું વધુ વિગતથી લખો.' },
  'fb.directMailNote': {
    en: 'Or email shalinpatel1102@gmail.com directly',
    gu: 'અથવા સીધો shalinpatel1102@gmail.com પર મેઇલ કરો',
  },

  // M3: Split-Screen Auth, Google OAuth & Bilingual Fallback Notices
  'auth.signinSub': {
    en: 'Access your private family ledger, budgets, and nominee shield.',
    gu: 'તમારી ખાનગી પરિવાર ખાતાવહી, બજેટ અને નોમિની સુરક્ષા ખોલો.',
  },
  'auth.signupSub': {
    en: 'Create your private family wealth workspace — zero bank logins required.',
    gu: 'બેંક પાસવર્ડ વિના તમારું ખાનગી પરિવાર સંપત્તિ ખાતું બનાવો.',
  },
  'auth.continueWithGoogle': {
    en: 'Continue with Google',
    gu: 'Google સાથે આગળ વધો',
  },
  'auth.orDivider': {
    en: 'or',
    gu: 'અથવા',
  },
  'auth.legalAckPrefix': {
    en: 'By continuing, you agree to our',
    gu: 'આગળ વધીને, તમે અમારી',
  },
  'auth.legalAckSuffix': {
    en: '.',
    gu: ' સ્વીકારો છો.',
  },
  'auth.legalTermsLink': {
    en: 'Terms of Service',
    gu: 'સેવાની શરતો',
  },
  'auth.legalPrivacyLink': {
    en: 'Privacy Policy',
    gu: 'ગોપનીયતા નીતિ',
  },
  'auth.switchToSignupPrompt': {
    en: 'New to Dhanora (ધનોરા)?',
    gu: 'Dhanora (ધનોરા) માં નવા છો?',
  },
  'auth.switchToSignupBtn': {
    en: 'Create an account',
    gu: 'નવું ખાતું બનાવો',
  },
  'auth.switchToSigninPrompt': {
    en: 'Already have an account?',
    gu: 'પહેલેથી ખાતું છે?',
  },
  'auth.switchToSigninBtn': {
    en: 'Log in',
    gu: 'લોગ ઇન કરો',
  },
  'auth.dismissNoticeAria': {
    en: 'Dismiss notification',
    gu: 'સૂચના બંધ કરો',
  },
  'auth.montageBadge': {
    en: 'Dhanora (ધનોરા) · Private Indian Family Wealth OS',
    gu: 'Dhanora (ધનોરા) · ખાનગી ભારતીય પરિવાર સંપત્તિ વ્યવસ્થા',
  },
  'auth.montageTitle': {
    en: 'Clarity for every rupee, SIP, and family nominee.',
    gu: 'દરેક રૂપિયા, SIP અને પરિવાર નોમિની માટે સંપૂર્ણ સ્પષ્ટતા.',
  },
  'auth.montageTrustLine': {
    en: 'Built for Indian families · INR & Multi-Currency · Zero Bank Passwords',
    gu: 'ભારતીય પરિવારો માટે નિર્મિત · બેંક પાસવર્ડ વિના સુરક્ષિત',
  },
  'auth.montagePulseTitle': {
    en: 'Family Pulse',
    gu: 'પરિવાર પલ્સ',
  },
  'auth.montagePulseSub': {
    en: 'Net Worth · 50/30/20 Cashflow',
    gu: 'કુલ સંપત્તિ · 50/30/20 બજેટ',
  },
  'auth.montageSipTitle': {
    en: 'SIP & FIRE',
    gu: 'SIP અને FIRE',
  },
  'auth.montageSipSub': {
    en: '20-Yr Step-Up Corpus · Age 90 Ready',
    gu: '20-વર્ષ SIP ભંડોળ · નિવૃત્તિ તૈયારી',
  },
  'auth.montageShieldTitle': {
    en: 'Nominee Shield',
    gu: 'નોમિની સુરક્ષા',
  },
  'auth.montageShieldSub': {
    en: '₹1.50 Cr Term + ₹15L Health Audited',
    gu: '₹1.50 Cr ટર્મ + ₹15L આરોગ્ય વીમો',
  },
  'auth.montageCalcTitle': {
    en: 'GST / Rent vs Buy',
    gu: 'ટેક્સ / ભાડું વિ. ખરીદી',
  },
  'auth.montageCalcSub': {
    en: 'FY 26-27 Old vs New Tax · GST Invoices',
    gu: 'FY 26-27 ટેક્સ તુલના · GST ઇન્વોઇસ',
  },
  'auth.montageReceiptTitle': {
    en: 'Quick Receipt Scan',
    gu: 'ઝડપી રસીદ સ્કેન',
  },
  'auth.montageReceiptSub': {
    en: 'Private Device Receipt Archive · CSV/JSON Export',
    gu: 'ખાનગી રસીદ સંગ્રહ · CSV/JSON નિકાસ',
  },
  'auth.oauthErrNotConfigured': {
    en: 'Google Sign-In is not configured on this server yet. Use email & password or Explore Demo Roles below.',
    gu: 'આ સર્વર પર Google સાઇન ઇન હજી સેટ નથી. નીચે ઇમેઇલ/પાસવર્ડ અથવા ડેમો ભૂમિકાઓ વાપરો.',
  },
  'auth.oauthErrCancelled': {
    en: 'Google sign-in was cancelled. You can retry anytime or sign in with email.',
    gu: 'Google સાઇન ઇન રદ કરવામાં આવ્યું. તમે ગમે ત્યારે ફરી પ્રયાસ કરી શકો છો અથવા ઇમેઇલથી સાઇન ઇન કરો.',
  },
  'auth.oauthErrInvalidState': {
    en: 'Could not verify the Google sign-in security token. Please try again.',
    gu: 'Google સાઇન ઇન સુરક્ષા ટોકન ચકાસી શકાયું નથી. કૃપા કરીને ફરી પ્રયાસ કરો.',
  },
  'auth.oauthErrStateExpired': {
    en: 'Your Google sign-in session expired. Please start again.',
    gu: 'તમારું Google સાઇન ઇન સત્ર સમાપ્ત થઈ ગયું છે. કૃપા કરીને ફરીથી શરૂ કરો.',
  },
  'auth.oauthErrTokenFailed': {
    en: 'Could not complete Google sign-in token exchange. Please retry or use email login.',
    gu: 'Google સાઇન ઇન પૂર્ણ થઈ શક્યું નહીં. કૃપા કરીને ફરી પ્રયાસ કરો અથવા ઇમેઇલ લોગિન વાપરો.',
  },
  'auth.oauthErrEmailUnverified': {
    en: 'Your Google email is not verified. Verify it with Google or register using email & password.',
    gu: 'તમારું Google ઇમેઇલ ચકાસાયેલ નથી. કૃપા કરીને Google માં ચકાસો અથવા ઇમેઇલથી ખાતું બનાવો.',
  },
  'auth.oauthErrAccountMismatch': {
    en: 'This email is already linked to a different Google account.',
    gu: 'આ ઇમેઇલ પહેલેથી અન્ય Google ખાતા સાથે જોડાયેલ છે.',
  },
  'auth.oauthErrInviteInvalid': {
    en: 'The family invite code was invalid or expired during Google sign-in.',
    gu: 'Google સાઇન ઇન દરમિયાન પરિવાર આમંત્રણ કોડ અમાન્ય અથવા સમાપ્ત થયેલ હતો.',
  },
  'auth.oauthErrOauthFailed': {
    en: 'Google sign-in failed unexpectedly. Please try again or sign in with email.',
    gu: 'Google સાઇન ઇન અણધારી રીતે નિષ્ફળ ગયું. કૃપા કરીને ફરી પ્રયાસ કરો અથવા ઇમેઇલથી લોગિન કરો.',
  },
  'auth.oauthErrOffline': {
    en: 'You appear to be offline. Connect to the internet to continue with Google.',
    gu: 'તમે હાલમાં ઑફલાઇન છો. Google સાથે આગળ વધવા ઇન્ટરનેટ ચાલુ કરો.',
  },
  'auth.reauthGooglePrompt': {
    en: 'Re-authenticate with Google to link your cloud billing session:',
    gu: 'તમારું ક્લાઉડ બિલિંગ સત્ર જોડવા Google સાથે ફરી સાઇન ઇન કરો:',
  },

  // M3: Folk Two-Pane Welcome Onboarding
  'onb.welcomeTitle': {
    en: 'Welcome to Dhanora (ધનોરા)',
    gu: 'Dhanora (ધનોરા) માં તમારું સ્વાગત છે',
  },
  'onb.welcomeSub': {
    en: 'Set up your family ledger in 3 calm steps — or apply a starter template right away.',
    gu: '3 સરળ પગલાંમાં તમારી પરિવાર ખાતાવહી તૈયાર કરો — અથવા તરત જ નમૂનો લાગુ કરો.',
  },
  'onb.stepDot1': { en: 'Pick template', gu: 'નમૂનો પસંદ કરો' },
  'onb.stepDot2': { en: 'Select members', gu: 'સભ્યો પસંદ કરો' },
  'onb.stepDot3': { en: 'Launch vault', gu: 'તિજોરી શરૂ કરો' },
  'onb.backBtn': { en: 'Back', gu: 'પાછા' },
  'onb.nextBtn': { en: 'Continue', gu: 'આગળ વધો' },
  'onb.launchVaultBtn': { en: 'Launch Vault', gu: 'તિજોરી શરૂ કરો' },
  'onb.membersHeading': {
    en: 'Select household members',
    gu: 'પરિવારના સભ્યો પસંદ કરો',
  },
  'onb.membersSub': {
    en: 'Choose who is starting in this vault — you can invite or edit members anytime.',
    gu: 'આ તિજોરીમાં કોણ સામેલ છે તે પસંદ કરો — તમે ગમે ત્યારે સભ્યો ઉમેરી શકો છો.',
  },
  'onb.memberOpt1': {
    en: 'Solo / Individual (1 Member)',
    gu: 'એક વ્યક્તિ (1 સભ્ય)',
  },
  'onb.memberOpt2': {
    en: 'Couple / Co-Managers (2 Adults)',
    gu: 'દંપતી / સહ-સંચાલક (2 સભ્યો)',
  },
  'onb.memberOpt3': {
    en: 'Joint Family (3+ Members)',
    gu: 'સંયુક્ત પરિવાર (3+ સભ્યો)',
  },
  'onb.launchHeading': {
    en: 'Ready to launch your Dhanora (ધનોરા) vault',
    gu: 'તમારી Dhanora (ધનોરા) તિજોરી શરૂ કરવા તૈયાર છે',
  },
  'onb.launchSub': {
    en: 'Review your setup below. All sample entries remain 100% editable and local-first.',
    gu: 'નીચે તમારી પસંદગી ચકાસો. બધી વિગતો 100% સુધારી શકાય તેવી અને સ્થાનિક છે.',
  },
  'onb.launchTemplateLabel': { en: 'Starter template', gu: 'શરૂઆતનો નમૂનો' },
  'onb.launchMembersLabel': { en: 'Household size', gu: 'પરિવારનું કદ' },
  'onb.checklistTitle': {
    en: 'Inside your Dhanora (ધનોરા) vault',
    gu: 'તમારી Dhanora (ધનોરા) તિજોરીમાં સામેલ',
  },
  'onb.chk1Title': {
    en: '50/30/20 Household Cashflow',
    gu: '50/30/20 પરિવાર રોકડ પ્રવાહ',
  },
  'onb.chk1Desc': {
    en: 'Track needs, wants, and savings envelopes across accounts.',
    gu: 'તમામ ખાતાઓમાં જરૂરિયાત, શોખ અને બચતનું સરળ વિભાજન.',
  },
  'onb.chk2Title': {
    en: 'Nominee & Insurance Shield',
    gu: 'નોમિની અને વીમા સુરક્ષા',
  },
  'onb.chk2Desc': {
    en: 'Audit missing nominees, term cover gaps, and emergency notes.',
    gu: 'ખૂટતા નોમિની, ટર્મ વીમાની ખામી અને કટોકટી માર્ગદર્શિકા.',
  },
  'onb.chk3Title': {
    en: 'Tax & FIRE Calculators',
    gu: 'ટેક્સ અને FIRE કેલ્ક્યુલેટર',
  },
  'onb.chk3Desc': {
    en: 'FY 26-27 Old vs New Tax, Rent vs Buy, and 20-yr SIP planners.',
    gu: 'FY 26-27 જૂનો/નવો ટેક્સ, ભાડું વિ. ખરીદી અને SIP આયોજન.',
  },
  'onb.chk4Title': {
    en: 'Private Advisor & Dependent Permissions',
    gu: 'ખાનગી સલાહકાર અને આશ્રિત પરવાનગીઓ',
  },
  'onb.chk4Desc': {
    en: 'Role-scoped views keep allowances and private packs separate.',
    gu: 'ભૂમિકા મુજબ ગોપનીયતા ખિસ્સાખર્ચ અને ખાનગી નોંધ અલગ રાખે છે.',
  },
  'onb.chk5Title': {
    en: 'Encrypted Sync & CSV Ownership',
    gu: 'સુરક્ષિત સિંક અને CSV માલિકી',
  },
  'onb.chk5Desc': {
    en: 'Works offline on this device and syncs across invited family devices with 1-click exports.',
    gu: 'આ ઉપકરણ પર ઑફલાઇન ચાલે છે અને આમંત્રિત સભ્યોના ઉપકરણોમાં સિંક થાય છે.',
  },
  'onb.closeAria': {
    en: 'Close templates dialog',
    gu: 'નમૂના વિન્ડો બંધ કરો',
  },

  // Hero 5-Slide Accessible Carousel (Part B5)
  'pub.heroSlides.ariaLabel': {
    en: 'Dhanora family finance highlights',
    gu: 'ધનોરા પરિવાર હિસાબની મુખ્ય ઝલક',
  },
  'pub.heroSlides.prevAria': {
    en: 'Previous highlight slide',
    gu: 'અગાઉની સ્લાઇડ',
  },
  'pub.heroSlides.nextAria': {
    en: 'Next highlight slide',
    gu: 'આગળની સ્લાઇડ',
  },
  'pub.heroSlides.dotAria': {
    en: 'Show slide {num} of 5: {title}',
    gu: 'સ્લાઇડ {num} / 5 જુઓ: {title}',
  },
  'pub.heroSlides.s1Tab': { en: '1. Monthly Sheet', gu: '૧. માસિક હિસાબ' },
  'pub.heroSlides.s1Title': {
    en: 'Live Monthly Household Statement',
    gu: 'જીવંત માસિક પરિવાર ખાતાવહી',
  },
  'pub.heroSlides.s2Tab': { en: '2. Family Roles', gu: '૨. પરિવાર ભૂમિકા' },
  'pub.heroSlides.s2Title': {
    en: 'One calm ledger for parents, partners & CA',
    gu: 'માતા-પિતા, ભાગીદાર અને CA માટે એક સરળ હિસાબ',
  },
  'pub.heroSlides.s2Desc': {
    en: 'Everyone sees only what they should — full access for partners, pocket-money view for dependents, read-only for your CA.',
    gu: 'દરેકને માત્ર જરૂરી વિગત દેખાય — ભાગીદાર માટે પૂર્ણ દૃશ્ય, બાળકો માટે મર્યાદિત અને CA માટે વાંચન-માત્ર.',
  },
  'pub.heroSlides.s3Tab': { en: '3. Receipts', gu: '૩. રોજના બિલ' },
  'pub.heroSlides.s3Title': {
    en: 'Log groceries & daily bills in 10 seconds',
    gu: 'કરિયાણું અને રોજના બિલ ૧૦ સેકન્ડમાં નોંધો',
  },
  'pub.heroSlides.s3Desc': {
    en: 'No bank passwords required. Snap or enter a bill once and watch your monthly category limit update live.',
    gu: 'કોઈ બેંક પાસવર્ડની જરૂર નથી. બિલ ઉમેરો અને માસિક બજેટ તરત જ અપડેટ થતું જુઓ.',
  },
  'pub.heroSlides.s4Tab': { en: '4. Tax Savings', gu: '૪. ટેક્સ બચત' },
  'pub.heroSlides.s4Title': {
    en: 'FY 2026-27 Old vs New Tax made effortless',
    gu: 'FY 2026-27 જૂનો વિ. નવો ટેક્સ એક નજરમાં',
  },
  'pub.heroSlides.s4Desc': {
    en: 'Compare deductions like 80C, 80D, and home loan interest side by side without touching a spreadsheet.',
    gu: '80C, 80D અને હોમ લોન વ્યાજની તુલના સ્પ્રેડશીટ વિના તરત જ કરો.',
  },
  'pub.heroSlides.s5Tab': { en: '5. Safety Pack', gu: '૫. નોમિની સુરક્ષા' },
  'pub.heroSlides.s5Title': {
    en: 'Emergency Nominee & Policy Safety Binder',
    gu: 'કટોકટી નોમિની અને વીમા સુરક્ષા ફાઇલ',
  },
  'pub.heroSlides.s5Desc': {
    en: 'Keep bank nominees, term insurance, SIP folios, and emergency contacts in one printable offline-ready family folder.',
    gu: 'બેંક નોમિની, ટર્મ વીમો, SIP અને કટોકટી સંપર્કો એક જ પ્રિન્ટ કરી શકાય તેવી સુરક્ષિત ફાઇલમાં રાખો.',
  },
} satisfies Record<string, BilingualEntry>;
