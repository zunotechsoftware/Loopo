/**
 * Copy for the footer's company / legal pages (/info/<slug>).
 *
 * NOTE: The Terms and Privacy text below is a plain-language starting point,
 * not legal advice. Have it reviewed and replaced with your approved legal
 * copy before launch.
 */
export interface InfoPageContent {
  title: string;
  intro: string;
  updated?: string;
  sections: { heading: string; body: string[] }[];
  cta?: { label: string; href: string };
}

export const INFO_PAGES: Record<string, InfoPageContent> = {
  about: {
    title: 'About Loopo',
    intro:
      'Loopo is a local marketplace for buying and selling pre-loved items. We help people give things a second life while saving money.',
    sections: [
      {
        heading: 'Our mission',
        body: ['Make buying and selling locally simple, safe and sustainable, so that fewer usable items end up in landfill.'],
      },
      {
        heading: 'How it works',
        body: [
          'Sellers post a listing with photos, price and location in a few minutes. Buyers browse nearby listings, chat with sellers and make offers.',
          'Sellers can verify their identity to earn a Verified badge, and every buyer can rate a seller after a completed deal.',
        ],
      },
      {
        heading: 'Trust & safety',
        body: ['Listings are reviewed before they go live, and anyone can report a listing, user or message that breaks our rules.'],
      },
    ],
    cta: { label: 'Start selling', href: '/sell/category' },
  },
  careers: {
    title: 'Careers',
    intro: 'We are a small team building a marketplace people trust. We would love to hear from you.',
    sections: [
      {
        heading: 'Open roles',
        body: ['There are no open positions listed right now. You can still send us your profile through Contact Support and we will keep it on file.'],
      },
    ],
    cta: { label: 'Contact us', href: '/contact-support' },
  },
  blog: {
    title: 'Loopo Blog',
    intro: 'Tips on selling faster, buying safely and living more sustainably.',
    sections: [
      {
        heading: 'Selling tips',
        body: [
          'Use clear photos in daylight, include the original bill or box if you have one, and price close to similar listings nearby.',
        ],
      },
      {
        heading: 'Buying safely',
        body: ['Meet in a public place, inspect the item before paying, and never send advance payments to someone you have not met.'],
      },
    ],
    cta: { label: 'Read safety tips', href: '/safety' },
  },
  terms: {
    title: 'Terms & Conditions',
    updated: 'December 2026',
    intro: 'By using Loopo you agree to these terms. Please read them carefully.',
    sections: [
      {
        heading: '1. Your account',
        body: ['You must provide accurate information and keep your login details secure. You are responsible for activity on your account.'],
      },
      {
        heading: '2. Listings',
        body: [
          'You may only list items you own and are legally allowed to sell. Listings must be accurate and must not include prohibited, counterfeit or illegal goods.',
          'Loopo may review, reject or remove any listing that breaks these terms.',
        ],
      },
      {
        heading: '3. Transactions',
        body: ['Deals are made directly between buyers and sellers. Loopo is not a party to the sale and does not guarantee items, payments or delivery.'],
      },
      {
        heading: '4. Conduct',
        body: ['Harassment, spam, fraud and misuse of other users\' personal information are not allowed and may lead to suspension.'],
      },
      {
        heading: '5. Changes',
        body: ['We may update these terms. Continued use of Loopo after an update means you accept the new terms.'],
      },
    ],
  },
  privacy: {
    title: 'Privacy Policy',
    updated: 'December 2026',
    intro: 'This policy explains what information Loopo collects and how it is used.',
    sections: [
      {
        heading: 'Information we collect',
        body: ['Account details (name, email, phone), listings you post, messages you send on Loopo, and approximate location when you allow it.'],
      },
      {
        heading: 'How we use it',
        body: ['To run the marketplace, show nearby listings, keep users safe, verify sellers, and contact you about your account.'],
      },
      {
        heading: 'Sharing',
        body: ['Your public profile and listings are visible to other users. We do not sell your personal data.'],
      },
      {
        heading: 'Your choices',
        body: ['You can edit your profile, change notification settings, or delete your account from Settings at any time.'],
      },
    ],
  },
  advertise: {
    title: 'Advertise on Loopo',
    intro: 'Reach buyers in your city with promoted listings and banner placements.',
    sections: [
      {
        heading: 'Boost your listings',
        body: ['Boosted listings appear higher in search and category pages so they get seen and sold faster.'],
      },
      {
        heading: 'Brand partnerships',
        body: ['For banner campaigns or bulk listing tools, contact our team and we will get back to you.'],
      },
    ],
    cta: { label: 'Contact sales', href: '/contact-support' },
  },
  partner: {
    title: 'Partner with Us',
    intro: 'Dealers, refurbishers and recyclers can work with Loopo to reach more buyers.',
    sections: [
      {
        heading: 'Who we work with',
        body: ['Verified businesses that sell used or refurbished goods, and services that help users buy and sell safely.'],
      },
    ],
    cta: { label: 'Get in touch', href: '/contact-support' },
  },
};
