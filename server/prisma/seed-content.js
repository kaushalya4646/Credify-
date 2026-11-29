// Seeds the public content pages and the Help Center with the text the site
// showed before this content became editable, so nothing changes at go-live.
// Safe to re-run: it only creates what doesn't exist yet and never overwrites
// an admin's edits. Run with: npm run seed:content
const prisma = require("../src/lib/prisma");

// Privacy Policy and Terms of Service said "Last updated: January 2026";
// About Us shows no date.
const PAGES = {
  "about-us": {
    "lastUpdated": "2026-10-01",
    "sections": [
      {
        "heading": "Our mission",
        "body": "To make verified skill, not pedigree, the currency of hiring."
      }
    ]
  },
  "privacy-policy": {
    "lastUpdated": "2026-01-01",
    "sections": [
      {
        "heading": "1. Information we collect",
        "body": "We collect information you provide directly, such as your name, email, education and work history, and the results of assessments you complete on Credify."
      },
      {
        "heading": "2. How we use your information",
        "body": "We use your information to verify your skills, generate your credential profile, and match you with relevant employers and career roles."
      },
      {
        "heading": "3. Sharing with employers",
        "body": "Verified skill credentials and profile details you choose to make public may be shared with recruiters searching for candidates. Raw assessment answers are never shared."
      },
      {
        "heading": "4. Your rights and choices",
        "body": "You may request a copy of your data, correct inaccurate information, or delete your account at any time from your profile settings."
      },
      {
        "heading": "5. Contact us",
        "body": "For privacy-related questions, reach us at privacy@credify.com."
      }
    ]
  },
  "terms-of-service": {
    "lastUpdated": "2026-01-01",
    "sections": [
      {
        "heading": "1. Acceptance of terms",
        "body": "By creating an account on Credify, you agree to these Terms of Service and our Privacy Policy."
      },
      {
        "heading": "2. Assessment integrity",
        "body": "You agree not to cheat, share answers, or use unauthorized assistance during assessments. Violations may result in revoked credentials or account suspension."
      },
      {
        "heading": "3. Employer obligations",
        "body": "Employers agree to use candidate data only for legitimate hiring purposes and not to redistribute verified credential data outside the platform."
      },
      {
        "heading": "4. Account termination",
        "body": "Credify may suspend or terminate accounts that violate these terms, engage in fraudulent activity, or misuse the platform."
      },
      {
        "heading": "5. Limitation of liability",
        "body": "Credify is provided \"as is\" without warranties of any kind. We are not liable for hiring decisions made based on platform data."
      }
    ]
  }
};

// The six Help Center cards (title + description), with the FAQs that the
// admin page's sample data had for three of them.
const HELP_CATEGORIES = [
  {
    "title": "Getting started",
    "description": "Creating your account, choosing a career role and setting up your profile.",
    "faqs": [
      {
        "question": "How do I create a Credify account?",
        "answer": "Sign up from the landing page and choose whether you're a candidate or a recruiter."
      },
      {
        "question": "Is Credify free to use?",
        "answer": "Candidates can verify skills for free. Recruiters have a free tier with paid plans for higher usage."
      }
    ]
  },
  {
    "title": "Assessments",
    "description": "Taking a skill assessment, understanding your score and retaking a test.",
    "faqs": [
      {
        "question": "How long does an assessment take?",
        "answer": "Most assessments take 20–40 minutes depending on the number of questions."
      }
    ]
  },
  {
    "title": "Verification",
    "description": "How skills get verified, badges and what recruiters see on your profile.",
    "faqs": [
      {
        "question": "How is a skill marked verified?",
        "answer": "A skill is verified once you pass its related assessment with a sufficient score."
      }
    ]
  },
  {
    "title": "For recruiters",
    "description": "Finding candidates, saving profiles and posting job vacancies.",
    "faqs": []
  },
  {
    "title": "Account & billing",
    "description": "Managing your account details, email preferences and subscription.",
    "faqs": []
  },
  {
    "title": "Privacy & security",
    "description": "How your data is used, stored and kept secure on Credify.",
    "faqs": []
  }
];

async function seedPages() {
  for (const [pageKey, { lastUpdated, sections }] of Object.entries(PAGES)) {
    const existing = await prisma.contentPage.findUnique({ where: { pageKey } });
    if (existing) {
      console.log(`- ${pageKey}: already exists, left as is`);
      continue;
    }
    await prisma.contentPage.create({
      data: {
        pageKey,
        lastUpdated: new Date(`${lastUpdated}T00:00:00Z`),
        sections: { create: sections.map((s, order) => ({ heading: s.heading, body: s.body, order })) },
      },
    });
    console.log(`+ ${pageKey}: ${sections.length} section(s)`);
  }
}

async function seedHelpCenter() {
  if ((await prisma.helpCategory.count()) > 0) {
    console.log("- help-center: categories already exist, left as is");
    return;
  }
  for (const [order, cat] of HELP_CATEGORIES.entries()) {
    await prisma.helpCategory.create({
      data: {
        title: cat.title,
        description: cat.description,
        glyph: null, // the public page keeps its built-in icon for these
        order,
        faqs: { create: cat.faqs.map((f, i) => ({ question: f.question, answer: f.answer, order: i })) },
      },
    });
  }
  const faqs = HELP_CATEGORIES.reduce((n, c) => n + c.faqs.length, 0);
  console.log(`+ help-center: ${HELP_CATEGORIES.length} categories, ${faqs} FAQs`);
}

seedPages()
  .then(seedHelpCenter)
  .then(() => console.log("Content seed done."))
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
