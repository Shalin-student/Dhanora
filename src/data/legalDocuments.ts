import type { PublicLegalPage } from '../types/finance';

export interface LegalSectionBlock {
  id: string;
  headingEn: string;
  headingGu: string;
  paragraphsEn: string[];
  paragraphsGu: string[];
  bulletsEn?: string[];
  bulletsGu?: string[];
}

export const LEGAL_EFFECTIVE_DATE = {
  en: 'Effective date: May 16, 2026 · Last updated: November 2026',
  gu: 'અમલી તારીખ: 16 મે, 2026 · અદ્યતન: નવેમ્બર 2026',
};

export const LEGAL_DOCUMENT_SECTIONS: Record<PublicLegalPage, LegalSectionBlock[]> = {
  privacy: [
    {
      id: 'privacy-collect',
      headingEn: '1. Information We Collect & Household Ownership',
      headingGu: '૧. અમે જે માહિતી એકત્રિત કરીએ છીએ અને પરિવારની માલિકી',
      paragraphsEn: [
        'Your privacy is foundational to Dhanora (ધનોરા) ("we", "our", or "us"). We only collect information genuinely needed to operate your private household income, budget, investment, and nominee organizer at https://hearthledger-7ar.pages.dev.',
      ],
      paragraphsGu: [
        'Dhanora (ધનોરા) ("અમે" અથવા "અમારું") માટે તમારી ગોપનીયતા સર્વોપરી છે. અમે ફક્ત તમારી ખાનગી પરિવાર આવક, બજેટ, રોકાણ અને નોમિની વ્યવસ્થાપન ચલાવવા માટે જરૂરી માહિતી જ એકત્રિત કરીએ છીએ.',
      ],
      bulletsEn: [
        'Information you voluntarily provide: household name, member names, display email address, family budgets, transactions, goals, insurance policy summaries, and optional receipt images uploaded by you.',
        'Optional Google OAuth sign-in profile: when you choose "Continue with Google", we receive your verified email address, Google subject identifier (sub), display name, and avatar strictly for authentication.',
        'Automatic security & session telemetry: essential HttpOnly session cookies (hl_session), short-lived signed OAuth state parameters, and edge request metadata used solely to prevent brute-force abuse.',
      ],
      bulletsGu: [
        'તમે સ્વેચ્છાએ આપેલી વિગતો: પરિવારનું નામ, સભ્યોના નામ, ઇમેઇલ, બજેટ, વ્યવહાર, લક્ષ્યો, વીમા વિગતો અને અપલોડ કરેલી રસીદો.',
        'વૈકલ્પિક Google OAuth લોગિન: જ્યારે તમે Google સાથે આગળ વધો છો, ત્યારે માત્ર ચકાસાયેલ ઇમેઇલ અને ઓળખ ID સુરક્ષિત લોગિન માટે વપરાય છે.',
        'આપોઆપ સુરક્ષા માહિતી: માત્ર સત્ર જાળવવા અને અનધિકૃત પ્રવેશ રોકવા માટે જરૂરી HttpOnly કૂકીઝ અને સુરક્ષા લોગ.',
      ],
    },
    {
      id: 'privacy-never',
      headingEn: '2. Strict Non-Collection of Banking Secrets',
      headingGu: '૨. બેંકિંગ પાસવર્ડ અને PIN ક્યારેય સંગ્રહિત ન કરવાની ખાતરી',
      paragraphsEn: [
        'Dhanora (ધનોરા) is built as a local-first ledger with isolated cloud sync so households never expose sensitive banking credentials.',
      ],
      paragraphsGu: [
        'Dhanora (ધનોરા) સ્થાનિક પ્રાથમિકતા અને અલગ ક્લાઉડ સિંક પર બનેલું છે જેથી પરિવારના સંવેદનશીલ બેંકિંગ લોગિન ક્યારેય જોખમમાં ન મૂકાય.',
      ],
      bulletsEn: [
        'We never ask for or store internet banking usernames, debit/credit card CVVs, ATM PINs, or UPI MPINs.',
        'Emergency Safety Pack guidance records document locations and policy numbers for nominees — never account passwords or secret recovery phrases.',
      ],
      bulletsGu: [
        'અમે ક્યારેય ઇન્ટરનેટ બેંકિંગ યુઝરનેમ, ડેબિટ/ક્રેડિટ કાર્ડ CVV, ATM PIN અથવા UPI MPIN માંગતા કે સંગ્રહિત કરતા નથી.',
        'કટોકટી સુરક્ષા પેક માત્ર દસ્તાવેજનું સ્થાન અને પોલિસી નંબર નોંધે છે — પાસવર્ડ કે ગુપ્ત પિન ક્યારેય નહીં.',
      ],
    },
    {
      id: 'privacy-use',
      headingEn: '3. Legal Bases & How We Process Data',
      headingGu: '૩. માહિતીના ઉપયોગના હેતુઓ અને કાયદેસર આધાર',
      paragraphsEn: [
        'We process personal and household data fairly and transparently under the Indian Digital Personal Data Protection (DPDP) Act and aligned international standards (GDPR):',
      ],
      paragraphsGu: [
        'અમે ભારતીય DPDP કાયદા અને આંતરરાષ્ટ્રીય ગોપનીયતા ધોરણો (GDPR) અનુસાર પારદર્શક રીતે માહિતીની પ્રક્રિયા કરીએ છીએ:',
      ],
      bulletsEn: [
        'Providing core ledger workflows, role-based views (Owner, Partner, Dependent allowance scope, and Advisor privacy redaction), and 1-click JSON/CSV exports.',
        'Processing Family Plus and Advisor Practice plan activations via licensed payment partners (Razorpay and Stripe) and issuing requested GST invoices.',
        'Delivering strictly transactional password-reset links, household invites, and user-initiated feedback confirmations via Resend.',
      ],
      bulletsGu: [
        'રોજિંદી ખાતાવહી, ભૂમિકા મુજબ ગોપનીયતા (માલિક, ભાગીદાર, આશ્રિત અને સલાહકાર) અને JSON/CSV નિકાસ પૂરા પાડવા.',
        'Razorpay અને Stripe દ્વારા સબ્સ્ક્રિપ્શન ચકાસણી અને GST ઇન્વોઇસ જારી કરવા.',
        'પાસવર્ડ રીસેટ લિંક, પરિવાર આમંત્રણો અને સપોર્ટ જવાબ મોકલવા માટે.',
      ],
    },
    {
      id: 'privacy-subprocessors',
      headingEn: '4. Infrastructure & Third-Party Subprocessors',
      headingGu: '૪. ઇન્ફ્રાસ્ટ્રક્ચર અને તૃતીય-પક્ષ સેવાઓ',
      paragraphsEn: [
        'We do not sell, rent, or broker personal or family financial data to advertisers, lenders, or mutual-fund distributors. Operational infrastructure is limited to audited providers:',
      ],
      paragraphsGu: [
        'અમે ક્યારેય તમારો વ્યક્તિગત કે પરિવારનો નાણાકીય ડેટા જાહેરાતકર્તાઓ, લોન એજન્ટો કે બ્રોકરોને વેચતા નથી:',
      ],
      bulletsEn: [
        'Cloudflare Pages, Workers & D1 (edge delivery and isolated household SQLite partitions).',
        'Google Identity / OAuth 2.0 (only when you explicitly click "Continue with Google").',
        'Razorpay & Stripe (payment checkout, webhook signature verification, and refund settlement).',
        'Resend (transactional account recovery & support notifications).',
      ],
      bulletsGu: [
        'Cloudflare Pages, Workers અને D1 (સુરક્ષિત એજ હોસ્ટિંગ અને અલગ પરિવાર ડેટાબેઝ).',
        'Google OAuth 2.0 (માત્ર ત્યારે જ જ્યારે તમે Google સાથે લોગિન પસંદ કરો).',
        'Razorpay અને Stripe (સુરક્ષિત ચુકવણી અને રિફંડ પ્રક્રિયા).',
        'Resend (પાસવર્ડ રીસેટ અને સપોર્ટ ઇમેઇલ સેવા).',
      ],
    },
    {
      id: 'privacy-security',
      headingEn: '5. Security Controls, Retention & Children Privacy',
      headingGu: '૫. સુરક્ષા પગલાં, ડેટા જાળવણી અને બાળકોની સુરક્ષા',
      paragraphsEn: [
        'All passwords are protected with OWASP-grade PBKDF2-SHA256 adaptive hashing (210,000 iterations with per-account random salts), and optional vault lock PINs are salted and hashed locally. Data in transit is encrypted over HTTPS/TLS. You retain full control over retention: delete individual items anytime or erase your entire household partition immediately from Settings.',
        'Dhanora (ધનોરા) does not knowingly allow children under 13 (or applicable minor age) to self-register independently. Supervised Dependent profiles may only be invited and managed directly by a verified adult Household Admin.',
      ],
      paragraphsGu: [
        'તમામ પાસવર્ડ PBKDF2-SHA256 (210,000 રાઉન્ડ અને અલગ સોલ્ટ) વડે તથા વૉલ્ટ લોક PIN સોલ્ટેડ હેશ વડે સુરક્ષિત હોય છે અને તમામ ડેટા TLS એન્ક્રિપ્શનથી સુરક્ષિત છે. તમે સેટિંગ્સમાંથી ગમે ત્યારે તમારો સમગ્ર ડેટા કાયમી દૂર કરી શકો છો.',
        '13 વર્ષથી નાના બાળકો સ્વતંત્ર રીતે ખાતું બનાવી શકતા નથી; માત્ર પુખ્ત પરિવાર એડમિન આમંત્રણ કોડ દ્વારા સુરક્ષિત આશ્રિત પ્રોફાઇલ ઉમેરી શકે છે.',
      ],
    },
    {
      id: 'privacy-rights',
      headingEn: '6. Your Rights & Policy Updates',
      headingGu: '૬. તમારા અધિકારો અને નીતિમાં ફેરફાર',
      paragraphsEn: [
        'You have the right to access, download (JSON/CSV), correct, or permanently delete your data, and to withdraw consent for optional emails anytime. Material updates to this Privacy Policy will reflect a revised effective date at the top of this page.',
      ],
      paragraphsGu: [
        'તમને તમારો ડેટા જોવાનો, JSON/CSV સ્વરૂપે ડાઉનલોડ કરવાનો, સુધારવાનો અને કાયમી કાઢી નાખવાનો સંપૂર્ણ અધિકાર છે. કોઈપણ મોટા ફેરફાર અહીં અદ્યતન તારીખ સાથે દર્શાવવામાં આવશે.',
      ],
    },
  ],
  terms: [
    {
      id: 'terms-acceptance',
      headingEn: '1. Platform Scope & Acceptance of Terms',
      headingGu: '૧. સેવાનો વ્યાપ અને શરતોની સ્વીકૃતિ',
      paragraphsEn: [
        'These Terms of Service ("Terms") govern your access to the Dhanora (ધનોરા) web application, progressive web app (PWA), sync endpoints, and financial calculators accessible at https://hearthledger-7ar.pages.dev ("Platform"), operated from Gujarat, India.',
        'By registering an account, continuing with Google, entering a family invite, or accessing a Workspace, you confirm you are at least 18 years old (or accessing a Dependent profile under parental/guardian Admin supervision) and agree to these Terms.',
      ],
      paragraphsGu: [
        'આ સેવાની શરતો ગુજરાત, ભારતથી સંચાલિત Dhanora (ધનોરા) વેબ એપ, PWA, ક્લાઉડ સિંક અને નાણાકીય કેલ્ક્યુલેટરના ઉપયોગને લાગુ પડે છે.',
        'ખાતું બનાવીને, Google વડે સાઇન ઇન કરીને અથવા પરિવાર આમંત્રણ સ્વીકારીને તમે ખાતરી આપો છો કે તમારી ઉંમર 18+ છે (અથવા પુખ્ત વાલીના નિરીક્ષણ હેઠળ આશ્રિત ખાતું વાપરો છો) અને આ શરતો સ્વીકારો છો.',
      ],
    },
    {
      id: 'terms-use',
      headingEn: '2. Acceptable Use & Platform Integrity',
      headingGu: '૨. યોગ્ય ઉપયોગ અને સિસ્ટમ સુરક્ષા નિયમો',
      paragraphsEn: [
        'You agree to use Dhanora (ધનોરા) strictly for legitimate personal, household, or authorized client financial organization. You may not:',
      ],
      paragraphsGu: [
        'તમે Dhanora (ધનોરા) નો ઉપયોગ માત્ર કાયદેસર વ્યક્તિગત, પરિવાર અથવા અધિકૃત ક્લાયન્ટ હિસાબ માટે કરવા સહમત થાઓ છો. તમે નીચેના કાર્યો કરી શકશો નહીં:',
      ],
      bulletsEn: [
        'Attempt to bypass household tenant isolation, role permission checks, CSRF/CORS safeguards, or OAuth state signatures.',
        'Run automated scrapers, credential-stuffing bots, or denial-of-service loads against https://hearthledger-7ar.pages.dev.',
        'Resell, white-label, or mirror Dhanora (ધનોરા) proprietary code or brand assets without explicit written permission.',
      ],
      bulletsGu: [
        'અલગ પરિવાર ડેટા સુરક્ષા, ભૂમિકા મર્યાદા અથવા OAuth ટોકન સુરક્ષા તોડવાનો પ્રયાસ કરવો.',
        'વેબસાઇટ પર ઓટોમેટેડ સ્ક્રેપિંગ કે બિનઅધિકૃત બોટ હુમલા કરવા.',
        'લેખિત મંજૂરી વિના Dhanora (ધનોરા) નું સોફ્ટવેર ફરીથી વેચવું કે નકલ કરવી.',
      ],
    },
    {
      id: 'terms-roles',
      headingEn: '3. Accounts, Household Roles & Advisor Privacy',
      headingGu: '૩. ખાતાઓ, પરિવાર ભૂમિકાઓ અને સલાહકાર ગોપનીયતા',
      paragraphsEn: [
        'Each registered account belongs strictly to its authenticated owner or invited household participant. Household Admins control member invitations and plan upgrades. Advisors invited to a household automatically receive a privacy-redacted workspace hiding personal emergency notes, lock PIN metadata, and excluded private records.',
      ],
      paragraphsGu: [
        'દરેક ખાતું તેના લોગિન ધારક સાથે સુરક્ષિત જોડાયેલું રહે છે. પરિવાર એડમિન સભ્ય આમંત્રણ અને પ્લાન અપગ્રેડ સંભાળે છે. આમંત્રિત સલાહકાર માટે ખાનગી નોંધ અને PIN આપોઆપ સુરક્ષિત રહે છે.',
      ],
    },
    {
      id: 'terms-billing',
      headingEn: '4. Subscriptions, Intro Pricing, Taxes & Refunds',
      headingGu: '૪. સબ્સ્ક્રિપ્શન, પ્રારંભિક કિંમતો, ટેક્સ અને રિફંડ',
      paragraphsEn: [
        'Core features remain free forever (Free tier). Paid upgrades — including Family Plus (currently offered at introductory ₹1 INR / test tier) and Advisor Practice (introductory ₹2 INR / test tier) — are billed transparently via Razorpay or Stripe upon explicit checkout.',
      ],
      paragraphsGu: [
        'મૂળભૂત સુવિધાઓ કાયમ મફત રહે છે. પેઇડ પ્લાન — પરિવાર પ્લસ (હાલમાં પ્રારંભિક ₹1 INR) અને સલાહકાર પ્રેક્ટિસ (₹2 INR) — તમારી સ્પષ્ટ મંજૂરી સાથે Razorpay અથવા Stripe દ્વારા પારદર્શક રીતે લેવાય છે.',
      ],
      bulletsEn: [
        'No silent auto-renewal traps: access grants cleanly per billing period without unexpected recurring drafts.',
        'Applicable GST/taxes are itemized clearly; enterprise/advisor buyers can attach their GSTIN before checkout.',
        'Every paid plan includes our 7-day full refund policy described under Refund & Cancellation.',
      ],
      bulletsGu: [
        'કોઈ છુપા ઓટો-રિન્યુઅલ ચાર્જ નહીં.',
        'લાગુ GST વિગતો ઇન્વોઇસમાં સ્પષ્ટ દર્શાવાય છે; GSTIN ઉમેરવાની સુવિધા ઉપલબ્ધ છે.',
        'દરેક પેઇડ પ્લાન પર 7-દિવસની સંપૂર્ણ રિફંડ ગેરંટી લાગુ પડે છે.',
      ],
    },
    {
      id: 'terms-disclaimer',
      headingEn: '5. Educational Software Disclaimer & Liability',
      headingGu: '૫. શૈક્ષણિક સોફ્ટવેર સ્પષ્ટતા અને જવાબદારીની મર્યાદા',
      paragraphsEn: [
        'Calculators (FIRE projection, Old vs New Income Tax Regime comparison, Rent vs Buy, Loan Prepay vs Invest) and portfolio analytics are educational self-help estimators — not SEBI-registered investment, legal, or chartered accountancy advice. To the fullest extent permitted by Indian law, Dhanora (ધનોરા) is provided "as is" and total aggregate liability shall not exceed the subscription fees paid by you in the preceding 12 months.',
      ],
      paragraphsGu: [
        'FIRE, જૂનો વિ. નવો ટેક્સ, ભાડું વિ. ખરીદી અને લોન કેલ્ક્યુલેટર માત્ર શૈક્ષણિક માર્ગદર્શન માટે છે — કોઈ SEBI-નોંધાયેલ રોકાણ કે કાયદાકીય સલાહ નથી. કોઈપણ દાવાની મહત્તમ જવાબદારી છેલ્લા 12 મહિનામાં ચૂકવેલ ફી સુધી મર્યાદિત રહેશે.',
      ],
    },
    {
      id: 'terms-law',
      headingEn: '6. Termination & Governing Law (Gujarat, India)',
      headingGu: '૬. ખાતું બંધ કરવું અને લાગુ કાયદો (ગુજરાત, ભારત)',
      paragraphsEn: [
        'You may stop using Dhanora (ધનોરા) and permanently erase your workspace anytime from Settings. These Terms are governed by the laws of India, with exclusive jurisdiction in the competent courts of Gujarat, India.',
      ],
      paragraphsGu: [
        'તમે ગમે ત્યારે સેટિંગ્સમાંથી તમારું ખાતું બંધ કરી શકો છો. આ શરતો ભારતના કાયદાઓને આધીન રહેશે અને તેનું ન્યાયક્ષેત્ર ગુજરાત, ભારતની અદાલતો રહેશે.',
      ],
    },
  ],
  'refund-policy': [
    {
      id: 'refund-eligibility',
      headingEn: '1. Transparent Cancellation & Settlement',
      headingGu: '૧. પારદર્શક રદ પ્રક્રિયા અને રિફંડ સમયમર્યાદા',
      paragraphsEn: [
        'Your Free tier budgets, goals, and exported archives remain unaffected even if you decide not to continue on a paid tier.',
      ],
      paragraphsGu: [
        'તમે પેઇડ પ્લાન બંધ કરો તો પણ તમારું મફત ખાતું, બજેટ અને નિકાસ કરેલ ડેટા સુરક્ષિત રહે છે.',
      ],
      bulletsEn: [
        'Immediate Request Window: Submit within 7 calendar days of any Family Plus or Advisor Practice payment.',
        'Settlement Speed: Approved refunds are initiated immediately to your original UPI ID, card, or bank account and settle within 5–7 business days via Razorpay or Stripe.',
        'Duplicate Payments: Any accidental double charge is refunded 100% automatically upon reporting your order or payment reference ID.',
      ],
      bulletsGu: [
        '7-દિવસનો સમયગાળો: કોઈપણ પેઇડ પ્લાનની ચુકવણીના 7 દિવસની અંદર વિનંતી કરો.',
        'પરત મળવાનો સમય: મંજૂર થયા પછી 5–7 કામકાજના દિવસોમાં UPI, કાર્ડ કે બેંક ખાતામાં રકમ પરત મળે છે.',
        'ડબલ ચાર્જ સુરક્ષા: ભૂલથી બે વાર રકમ કપાઈ હોય તો સંદર્ભ નંબર આપતાં 100% રકમ પરત કરાય છે.',
      ],
    },
    {
      id: 'refund-how',
      headingEn: '2. How to Request a Refund',
      headingGu: '૨. રિફંડની વિનંતી કેવી રીતે કરવી',
      paragraphsEn: [
        'Email shalinpatel1102@gmail.com from your registered account address with your Payment ID / Invoice Reference, or submit via the in-app Feedback & Support button under Billing / Refund.',
      ],
      paragraphsGu: [
        'તમારા રજિસ્ટર્ડ ઇમેઇલ પરથી પેમેન્ટ ID / ઇન્વોઇસ નંબર સાથે shalinpatel1102@gmail.com પર મેઇલ કરો અથવા એપની અંદરના Feedback & Support દ્વારા સંદેશ મોકલો.',
      ],
    },
  ],
  contact: [
    {
      id: 'contact-topics',
      headingEn: 'How Our Support & Grievance Desk Helps',
      headingGu: 'અમારું સપોર્ટ અને ફરિયાદ નિવારણ ડેસ્ક કેવી રીતે મદદ કરે છે',
      paragraphsEn: [
        'Whether you need invoice GST corrections, a 7-day refund settlement, multi-family Advisor seats, or a DPDP data verification response, our India-based desk replies directly within 24 business hours.',
      ],
      paragraphsGu: [
        'GST ઇન્વોઇસ સુધારો હોય, 7-દિવસની રિફંડ વિનંતી હોય, સલાહકાર ખાતાની મદદ હોય કે DPDP ડેટા વિનંતી — અમારી ટીમ 24 કામકાજના કલાકોમાં સીધો જવાબ આપે છે.',
      ],
      bulletsEn: [
        'Billing, Razorpay UPI Verification & GST Invoices — Include your order ID or GSTIN.',
        'DPDP / GDPR Privacy Requests — Use Settings → Export JSON or Delete Account anytime, or email us from your verified household owner address.',
        'Google OAuth / Account Recovery — Reach out if a household invite link expires or needs role adjustment.',
      ],
      bulletsGu: [
        'બિલિંગ, Razorpay UPI ચકાસણી અને GST ઇન્વોઇસ — તમારો ઓર્ડર નંબર કે GSTIN સાથે લખો.',
        'DPDP / ગોપનીયતા વિનંતી — સેટિંગ્સમાંથી સીધું JSON નિકાસ અથવા ખાતું દૂર કરી શકાય છે.',
        'Google OAuth કે ખાતા રિકવરી — આમંત્રણ કોડ કે ભૂમિકા સહાય માટે સંપર્ક કરો.',
      ],
    },
  ],
};
