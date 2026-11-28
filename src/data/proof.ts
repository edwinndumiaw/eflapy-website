export type ProofCategory = 'meta' | 'google' | 'seo';

export const PROOF_CATEGORIES: { id: ProofCategory; label: string }[] = [
  { id: 'meta', label: 'Meta Ads' },
  { id: 'google', label: 'Google Ads' },
  { id: 'seo', label: 'SEO' },
];

export interface ProofItem {
  slug: string;
  category: ProofCategory;
  client: string;
  context: string;
  headline: { value: string; label: string };
  stats: { value: string; label: string }[];
  summary: string;
  pages: number;
  sizeMb: number;
}

export const PROOF: ProofItem[] = [
  {
    slug: 'dannys-desks-meta-ads',
    category: 'meta',
    client: "Danny's Desks",
    context: 'Australia · Office furniture ecommerce',
    headline: { value: '25.69x', label: 'Return on ad spend' },
    stats: [
      { value: '$15,755', label: 'Sales from ads' },
      { value: '$611.91', label: 'Ad spend' },
      { value: '40 days', label: 'Campaign length' },
    ],
    summary:
      'High priced desks, a $10 a day budget and no ad structure. We rebuilt the account with a proper funnel and got 14 purchases worth $15,755. Before us, $3,616 in spend had brought 8.',
    pages: 9,
    sizeMb: 2.5,
  },
  {
    slug: 'ee-kids-parties-google-ads',
    category: 'google',
    client: 'EE Kids Parties',
    context: 'Australia · Kids party entertainment',
    headline: { value: '40', label: 'Conversions in one week' },
    stats: [
      { value: '8.0%', label: 'Click through rate' },
      { value: '8.1%', label: 'Conversion rate' },
      { value: '$1.52', label: 'Average cost per click' },
    ],
    summary:
      'Search and Performance Max campaigns across Sydney, Melbourne and Brisbane. One week of the live report: 458 clicks, 38 lead forms and 2 bookings on $695 of spend.',
    pages: 8,
    sizeMb: 2.0,
  },
  {
    slug: 'glownova-skincare-meta-ads',
    category: 'meta',
    client: 'GlowNova Skincare',
    context: 'India · Direct to consumer skincare',
    headline: { value: '6.4x', label: 'Return on ad spend, up from 1.8x' },
    stats: [
      { value: '65%', label: 'Lower cost per purchase' },
      { value: '₹79.4L', label: 'Revenue from ads' },
      { value: '90 days', label: 'Engagement' },
    ],
    summary:
      'One campaign, two tired images and no retargeting. We split the account into a full funnel, tested hooks and formats, then scaled the winners. Cost per purchase fell from ₹520 to ₹184.',
    pages: 11,
    sizeMb: 11.6,
  },
  {
    slug: 'meta-ads-portfolio-4-brands',
    category: 'meta',
    client: 'Meta Ads portfolio: 4 brands',
    context: 'Interiors, hospitality, education, fintech',
    headline: { value: '2,276', label: 'Leads and enquiries' },
    stats: [
      { value: '$4.66', label: 'Lowest cost per enquiry' },
      { value: '850', label: 'Leads for one hotel brand' },
      { value: '4.87%', label: 'Best click through rate' },
    ],
    summary:
      'Four lead generation accounts, each with its own targeting, creative tests and retargeting. The PDF covers results on Facebook and Instagram, cost per lead and the ads that ran.',
    pages: 34,
    sizeMb: 5.1,
  },
  {
    slug: 'meta-ads-results-11-businesses',
    category: 'meta',
    client: 'Meta Ads results: 11 businesses',
    context: 'Ecommerce and service businesses',
    headline: { value: '11', label: 'Ad accounts, straight from Ads Manager' },
    stats: [
      { value: '6', label: 'Ecommerce stores' },
      { value: '5', label: 'Service businesses' },
    ],
    summary:
      'Home decor, bean bags, off road gear, flowers, wall panels and a grow shop, plus boat registration, private transfers, home buying, grass imports and repairs. Unedited Ads Manager screenshots for each.',
    pages: 15,
    sizeMb: 5.3,
  },
  {
    slug: 'smoking-vibes-seo',
    category: 'seo',
    client: 'Smoking Vibes',
    context: 'Ecommerce · Smoke and vape retail',
    headline: { value: '13x', label: 'Organic traffic in 6 months' },
    stats: [
      { value: '102K', label: 'Clicks from Google' },
      { value: '2.7M', label: 'Search impressions' },
      { value: '8.6K', label: 'Keywords ranking' },
    ],
    summary:
      'A slow site with low authority in a competitive niche. We fixed the technical problems, rewrote the content, built links and worked on local search. Search Console, Analytics and SEMrush data inside.',
    pages: 7,
    sizeMb: 1.2,
  },
];
