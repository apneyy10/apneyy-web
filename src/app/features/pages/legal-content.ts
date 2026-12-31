/**
 * Apneyy legal documents, as supplied by the owner on 11 Dec 2026.
 * Keep the wording as given. Added since, in the privacy policy: what "Get Quote"
 * and "Send Enquiry" collect and pass on (28 Dec 2026), and that quotes may go to similar businesses (31 Dec 2026). Formatting per line:
 *   "## Heading"   section heading
 *   "- item"       bullet (consecutive bullets form one list)
 *   "! text"       highlighted notice
 *   "**Lead** text" paragraph that starts with bold words
 *   anything else  a paragraph
 * The business and admin sites link here, so paths must not change.
 */
export type LegalKind =
  | 'terms'
  | 'privacy'
  | 'cookies'
  | 'guidelines'
  | 'business-terms'
  | 'refund'
  | 'copyright'
  | 'grievance'
  | 'data-sources';

export interface LegalDoc {
  kind: LegalKind;
  path: string;
  title: string;
  description: string;
  /** Left out on pages whose supplied text has no date; the contact box is hidden there too. */
  updated?: string;
  body: string;
}

export const LEGAL_UPDATED = 'December 11, 2026';

export const LEGAL_DOCS: LegalDoc[] = [
  {
    kind: 'terms',
    path: '/terms',
    title: 'Terms of Service',
    description: 'The terms for using Apneyy.',
    updated: LEGAL_UPDATED,
    body: `
! PLEASE READ CAREFULLY: These Terms include binding, individual arbitration in India (Section 17) and you waive class actions.
By using apneyy.com, you agree to these Terms.
## 1. Definitions
- "You" = you, as a user.
- "We / Us / Apneyy" = Apneyy, its founders, team, and successors.
- "Apneyy Platforms" = apneyy.com, Apneyy app, and any other website, app, social page, product, or service owned, operated, or controlled by Apneyy now or in the future — including Apneyy Business, Apneyy Search, Apneyy Maps, Apneyy Reviews, and any partner / white-label version of Apneyy.
- "Content" = text, photos, videos, ratings, reviews, business info, messages, and all other data.
- "Your Content" = Content you submit.
- "Apneyy Content" = Content we create — design, logo, layout, features.
## 2. What Apneyy Is - And Is Not
Apneyy is an independent local business discovery platform. We are not Yelp, Google, DoorDash, Uber, or any other platform. We are not affiliated with, endorsed by, or sponsored by them. Any third-party names belong to their owners.
A listing does not mean we endorse, guarantee, or have verified that business.
## 3. Free Listings - No Pricing Right Now
All business listings on Apneyy are currently free. No pricing clause applies. If we ever introduce paid features, we will update these Terms first.
## 4. Public Information - How Listings Are Created
We create listings using information that is already publicly available — name, category, address, phone, website, hours, public details. We do not copy private or password-protected data.
If info is wrong, duplicate, closed, or you want it reviewed, contact us. We will review in good faith and correct or remove where reasonable or required by law.
## 5. No Discrimination - Open To Everyone
Apneyy does not discriminate based on origin, nationality, race, religion, gender, caste, ethnicity, language, disability, or background of any business owner or user. Any lawful business from any origin is welcome.
## 6. Your Account
You agree to provide true info, keep your password safe, and be responsible for your account. You must be 18+ or use with parent/guardian permission. We may suspend/close your account for violations.
## 7. Your Content - You Own It, You Are Responsible For It
You own Your Content and are solely responsible for it. By posting, you confirm it is your honest opinion / own photo, not false, misleading, defamatory, or illegal, and you have the right to post it.
You give Apneyy a worldwide, non-exclusive, royalty-free, transferable, sublicensable, perpetual license to use, display, reproduce, modify, translate, distribute, and promote Your Content in connection with Apneyy.
## 7A. Cross-Platform Use By Apneyy - Very Important
By using Apneyy, you agree that Apneyy.com may use, share, display, republish, and reuse your data, listings, and content across its other platforms.
This includes, but is not limited to:
- a) Your Content — reviews, ratings, photos, videos, comments, check-ins, profile info, and suggestions
- b) Business Data — business name, category, address, phone, website, hours, menus, services, photos, and public business information
- c) Aggregated & Anonymized Data — trends, ratings summaries, search insights, and statistics with no personal identifiers
- d) Usage Data — how you search, browse, click, save, and interact with Apneyy
We may use this data across all Apneyy Platforms — present and future — including our website, app, social channels, newsletters, search results, maps, partner sites, APIs, and any new Apneyy product we launch.
We may also display your public reviews / business listings on our other platforms without additional notice or payment to you. You will not receive compensation for this cross-platform use.
This cross-platform license continues even if you delete your account or stop using one platform, for content already shared, as permitted by law.
If you do not want your content used across Apneyy Platforms, do not post it on Apneyy.
## 8. Our Right To Moderate Content
We reserve the right — but have no obligation — to screen, edit, remove, hide, or reinstate any Content at any time, for any reason, without notice. We may remove fake, abusive, spam, hateful, harassing, defamatory, or illegal content.
We are a platform / intermediary, not the author or publisher of User Content.
## 9. Rules - What You Must NOT Do
You agree NOT to:
- a) Post fake / paid reviews without disclosure, or review your own / employer’s / competitor’s business to manipulate ratings
- b) Harass, threaten, or post hate speech
- c) Impersonate anyone
- d) Post personal / private data about others
- e) Use bots, scrapers, or automated tools to mass-copy Apneyy data
- f) Hack, overload, disrupt, or reverse-engineer Apneyy
- g) Use Apneyy for illegal activity or fraud
- h) Offer or accept money to remove / change reviews
- i) Post incentivized reviews without clear disclosure
## 10. Business Accounts - Claiming Your Business
If you claim a business, you confirm you are the owner or authorized rep. You may update info, respond to reviews, and add photos. You may not demand removal of honest negative reviews, pay for positive reviews in violation of law, misrepresent your business, or harass reviewers.
Claiming does not give you ownership of the listing page or user reviews.
## 11. Communications & Cross-Platform Sharing
By using Apneyy, you agree to receive emails, push, SMS, and messages from us and from businesses/users through Apneyy.
You also agree we may share your public profile, reviews, and business interactions across Apneyy Platforms to show a unified experience — e.g., a review you wrote on apneyy.com may appear on our Apneyy app or other Apneyy property.
You can opt out of marketing, but not service / security messages.
## 12. Third-Party Links, Maps & Services
Apneyy may show third-party links/maps/services. We do not control them and are not responsible for them. Use at your own risk.
## 13. Intellectual Property
All Apneyy logos, design, code, layout, and branding belong to Apneyy. Business names / trademarks belong to those businesses. We use them only to identify the business (nominative fair use), not to imply endorsement.
## 14. Disclaimers
THE SERVICE IS PROVIDED "AS IS", "WITH ALL FAULTS", "AS AVAILABLE". We make no promises about quality, completeness, accuracy, or reliability of any listing, review, or content. Reviews are opinions, not facts verified by Apneyy. We do not guarantee Apneyy will always be available or error-free.
## 15. Limitation of Liability
To the maximum extent permitted by law, Apneyy will NOT be liable for indirect, incidental, consequential, loss of profit, loss of business, or loss of reputation damages. Our total liability, if any, will not exceed INR 1,000 or what you paid us in the last 12 months, whichever is lower — since listings are currently free.
## 16. Indemnification - You Protect Us
You agree to defend and indemnify Apneyy from any claim, loss, or legal cost arising from Your Content, your use, your violation of these Terms or law, or your business / products / services.
## 17. Dispute Resolution, Governing Law & Backend Operations
Apneyy is operated and managed from India. Backend operations, data processing, and management are held in India. These Terms are governed by laws of India.
- Step 1 - Talk First: Email us, 30 days to resolve friendly.
- Step 2 - Arbitration: Binding, individual arbitration in New Delhi, India, under Arbitration and Conciliation Act, 1996, in English, single arbitrator appointed by Apneyy. You waive jury trial and class actions. Claims must be brought within 1 year.
## 18. Termination, Changes & General Terms
- a) You can stop using Apneyy anytime.
- b) We may close your account / remove content anytime, for any or no reason, without notice.
- c) Sections 1, 7, 7A, 11, 13, 14, 15, 16, 17, 18 survive termination.
- d) We may update Terms anytime. Continued use = acceptance.
- e) Entire agreement, severability, no waiver, assignment as before.
## Contact
Via apneyy.com for correction, removal, legal notice, or grievance.
By using Apneyy, you confirm you have read and agree to these Terms, including cross-platform use in Section 7A.
`,
  },
  {
    kind: 'privacy',
    path: '/privacy',
    title: 'Privacy Policy',
    description: 'What Apneyy collects, why, and how we use it.',
    updated: 'December 31, 2026',
    body: `
Welcome to Apneyy. We respect your privacy. This policy explains what we collect, why, and how we use it across Apneyy Platforms.
## a) Who We Are
Apneyy is operated and managed from India. Backend operations, data processing, and management are held in India.
## b) What We Collect
- You give us: Name, email, phone, ZIP code, date of birth and field of work (if you add them), profile photo, reviews, photos, business details, messages.
- When you ask a business for a quote or send it an enquiry: Name, phone, email, your message, and for insurance your age, the types of insurance and the coverage you need.
- Automatically: Device, browser, IP, location (if you allow), pages viewed, searches, clicks, app usage.
- Public Business Data: Business name, category, address, phone, website, hours — from public sources.
- Cookies: See our Cookie Policy.
## c) Why We Collect It
To show listings, show reviews, improve search, prevent spam/fraud, personalize your experience, communicate with you, and comply with Indian law.
## d) Cross-Platform Use - Very Important
Apneyy.com may use, share, display, and reuse your data across its other platforms.
That means your public reviews, ratings, photos, business listings, and aggregated data may appear on apneyy.com, Apneyy app, and any future Apneyy website, app, social page, product, or partner platform owned by Apneyy.
We may also share anonymized / aggregated data (no name, no phone, no email) across platforms for trends, search, and analytics.
Your private data — like your password, private messages, and payment details (if any in future) — will NOT be made public.
## e) Who We Share With
- Service providers who help us run Apneyy (hosting, analytics, maps, email) — only what they need.
- Law enforcement / courts when required by Indian law.
- Business owners — only your public review / public profile, not your private contact info. The one exception: when you ask a business for a quote or send it an enquiry, we pass your request and your contact details on to that business. When you ask for a quote, we may also pass them on to similar businesses in your area, and they may contact you.
We do not sell your personal data.
## f) No Discrimination
We do not collect or use your data to discriminate based on origin, nationality, race, religion, gender, caste, ethnicity, language, or disability.
## g) Your Rights
You can ask us to:
- See what data we have about you
- Correct wrong data
- Delete your account / personal data (public reviews may stay anonymized if required by law)
- Withdraw consent for marketing
Email us via apneyy.com. We will respond within a reasonable time.
## h) Data Retention
We keep data as long as needed to run Apneyy, or as required by law. Deleted accounts may retain anonymized data for analytics.
## i) Security
We use reasonable security measures, but no internet service is 100% secure. Keep your password safe.
## j) Children
Apneyy is not for children under 18 without parent/guardian permission.
## k) Changes
We may update this policy. Continued use = acceptance.
## Contact
Via apneyy.com for privacy / grievance requests.
`,
  },
  {
    kind: 'cookies',
    path: '/cookie-policy',
    title: 'Cookie Policy',
    description: 'How Apneyy uses cookies.',
    updated: LEGAL_UPDATED,
    body: `
## What Are Cookies?
Small files stored on your device to remember you and make Apneyy work better.
## What We Use
- Essential: Login, security, load pages. Apneyy won't work without these.
- Preferences: Remember your city, language, saved businesses.
- Analytics: Understand which pages people love, so we can improve.
- Marketing: Show relevant Apneyy content across Apneyy Platforms and partner sites.
- Cross-Platform: Your cookie / preference data may be used across Apneyy Platforms to give you a unified experience.
## Your Choice
You can block cookies in your browser, but some features may not work. You can clear cookies anytime.
By using Apneyy, you agree to our use of cookies.
`,
  },
  {
    kind: 'guidelines',
    path: '/review-guidelines',
    title: 'Content & Review Guidelines',
    description: 'The rules for reviews, photos and other content on Apneyy.',
    updated: LEGAL_UPDATED,
    body: `
Apneyy is built on honest opinions. Please follow these rules:
## DO
- Write your own honest experience
- Be specific — what you liked, what could be better
- Post your own photos
- Be respectful, even if you had a bad experience
- Disclose if you got a freebie / incentive — e.g. "I got a free dessert for this review"
## DON'T
- Post fake reviews — for your own business, friend's business, or competitor
- Copy reviews from Google / Yelp / other sites and claim as yours
- Post hate, harassment, threats, slurs, or personal attacks
- Post private info — phone numbers, home address, license plates
- Post ads, spam, or links to your own business in reviews
- Offer / accept money to change or remove a review
- Post reviews about a business you never visited
## What Happens If You Break Rules?
We may hide, remove, or edit your review, warn you, suspend, or ban your account — without notice.
## For Businesses
You cannot pay for positive reviews, threaten reviewers, or ask staff/family to post fake reviews. You CAN respond politely to every review.
## Apneyy Is A Platform
Reviews are opinions of users, not facts verified by Apneyy. We are an intermediary under Indian IT law.
`,
  },
  {
    kind: 'business-terms',
    path: '/business-terms',
    title: 'Business Terms',
    description: 'Extra terms for business owners who list or manage a business on Apneyy.',
    updated: LEGAL_UPDATED,
    body: `
These Business Terms apply in addition to our main Terms of Service if you claim or manage a business on Apneyy.
## a) Free Listing
All listings are currently free. No pricing, no hidden charges. If we launch paid plans later, we will inform you first.
## b) Claiming
By claiming, you confirm you are the owner or authorized rep. You must provide true info.
## c) What You Can Do
Update name, category, address, phone, hours, website, photos, offers, and respond to reviews.
## d) What You Cannot Do
- Demand removal of honest negative reviews
- Pay / incentivize for positive reviews in violation of law
- Misrepresent your business, prices, or services
- Harass reviewers or post fake reviews for competitors
- Use Apneyy data to spam users
## e) Cross-Platform Use
Your business listing, photos, offers, and responses may be shown across all Apneyy Platforms — website, app, social, partner sites, and future Apneyy products. You agree to this by claiming / keeping your listing.
## f) No Discrimination
Apneyy lists businesses equally, regardless of origin, nationality, race, religion, gender, caste, ethnicity, or background of the owner.
## g) Removal / Correction Request
You can request correction or removal if listing is duplicate, wrong, closed, or violates law. Email us via apneyy.com. We will review in good faith.
Claiming does NOT give you ownership of the Apneyy page or user reviews. Apneyy controls page layout and display.
## h) Termination
We may unclaim, suspend, or remove your business account for violations, fraud, or legal reasons.
`,
  },
  {
    kind: 'refund',
    path: '/refund-policy',
    title: 'No-Charge / Refund Policy',
    description: 'Apneyy is free. What that means for payments and refunds.',
    updated: LEGAL_UPDATED,
    body: `
Simple and clear:
! Currently, Apneyy is 100% Free.
- We do not charge businesses to be listed.
- We do not charge users to search, review, or use Apneyy.
Therefore:
- There is no payment to refund right now.
- No subscription, no setup fee, no hidden fee.
If we ever introduce paid features in the future, we will:
- Update these Terms + this Policy first
- Tell you the price clearly BEFORE you pay
- Only charge with your consent
Any future refund terms will be published at that time.
`,
  },
  {
    kind: 'copyright',
    path: '/copyright',
    title: 'Copyright & Takedown Policy (DMCA / IT Act)',
    description: 'How to report content that infringes your copyright (DMCA / IT Act).',
    updated: LEGAL_UPDATED,
    body: `
We respect copyright and intellectual property.
## If You Own Content Posted Without Permission
Send us a takedown notice via apneyy.com with:
- Your name + contact
- Link to the Apneyy content
- Proof you own it / are authorized
- Statement that you believe in good faith it is infringing
- Your signature (electronic is fine)
We will review and remove / disable access as required by Indian law, and notify the poster if applicable.
## If You Posted Content That Was Removed
You can send a counter-notice explaining why you believe it was a mistake.
## Repeat Infringers
We may ban accounts that repeatedly infringe.
## Business Names / Trademarks
We use business names only to identify the business (nominative fair use). If you are a trademark owner and believe misuse, contact us.
`,
  },
  {
    kind: 'grievance',
    path: '/grievance',
    title: 'Grievance Redressal & Legal Notice',
    description: 'How to raise a complaint or send a legal notice to Apneyy.',
    updated: LEGAL_UPDATED + ' | As per Indian IT Rules',
    body: `
- Grievance Officer: To be appointed — contact via apneyy.com
- Backend Operations: India
- Governing Law: India | Jurisdiction: New Delhi, India
## How To Complain
For any complaint — wrong listing, fake review, privacy issue, copyright, harassment, or legal notice — contact us via apneyy.com with:
- Your name, link to the page, and what is wrong
- Screenshot if possible
We will acknowledge and try to resolve within a reasonable time as per Indian IT Rules.
## Disclaimer
Apneyy is an intermediary. We do not author user reviews. We act on valid legal notices as required by law.
By using Apneyy, you agree to all policies above + our Terms of Service.
`,
  },
  {
    // Licence attribution supplied by the owner. The Foursquare notice must be kept in full.
    kind: 'data-sources',
    path: '/data-sources',
    title: 'Data Sources & Licenses',
    description: 'Where Apneyy business listings come from, and the licenses that apply to that data.',
    body: `
Some business listings on Apneyy are derived from the Foursquare OS Places dataset, licensed under the Apache License, Version 2.0.
**Notice of changes by Apneyy:** Records were filtered, deduplicated, recategorized, and enriched with additional fields. Listing information may be incomplete or out of date. Businesses may claim and correct their listing.
## Foursquare OS Places Notice
© 2026 Foursquare Labs, Inc. All rights reserved.
The Foursquare OS Places dataset (the "Data") is licensed under the Apache License, Version 2.0 (the "License"). You may not use, modify, or distribute the Data except in compliance with the License.
As set forth more fully in the License, if you use, modify, or distribute the Data, you must:
- provide recipients with a copy of the License.
- if applicable, include prominent notices to the extent you've changed the Data.
- preserve attribution to Foursquare, including preserving the full content of this NOTICE.txt file.
To ensure appropriate attribution to Foursquare, we recommend the following:
- if using/distributing the Data in flat file form as-is or after making changes/modifications: include this NOTICE.txt file, which may be modified to include an additional notice of your changes/modifications, if any.
- if using/distributing the Data in API form as-is or after making changes/modifications: include a copy of the content from this NOTICE.txt file prominently in your developer documentation for such API, which may be modified to include an additional notice of your changes/modifications, if any.
You may obtain a copy of the License at: http://www.apache.org/licenses/LICENSE-2.0
Unless required by applicable law or agreed to in writing, the Data is distributed on an "AS IS" BASIS, WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
`,
  },
];

/** `lead` is the bold start of a paragraph; `url` is a web address that ends it. */
export type LegalBlock = { type: 'h'; text: string } | { type: 'p'; text: string; lead?: string; url?: string } | { type: 'note'; text: string } | { type: 'ul'; items: string[] };

/** Splits a document body into headings, paragraphs, notices and lists. */
export function parseLegal(body: string): LegalBlock[] {
  const out: LegalBlock[] = [];
  for (const raw of body.split('\n')) {
    const line = raw.trim();
    if (!line) continue;
    if (line.startsWith('## ')) out.push({ type: 'h', text: line.slice(3) });
    else if (line.startsWith('! ')) out.push({ type: 'note', text: line.slice(2) });
    else if (line.startsWith('- ')) {
      const last = out[out.length - 1];
      if (last?.type === 'ul') last.items.push(line.slice(2));
      else out.push({ type: 'ul', items: [line.slice(2)] });
    } else {
      const [, lead, text, url] = /^(?:\*\*(.+?)\*\*)?(.*?)(https?:\/\/\S+)?$/.exec(line)!;
      out.push({ type: 'p', text, lead, url });
    }
  }
  return out;
}

export function legalDoc(kind: LegalKind): LegalDoc {
  return LEGAL_DOCS.find(d => d.kind === kind) ?? LEGAL_DOCS[0];
}
