// Sample data for first-time visitors. Only used when the user explicitly opts in.

export const DEMO_JD = `Senior UX/Product Designer
PaySprint | Singapore (Hybrid)

About PaySprint
PaySprint is a Series B fintech building the payments infrastructure for Southeast Asia's gig economy. We process over $2B in annual payment volume across 8 markets and are scaling our platform to serve 10 million freelancers and SMEs by 2026.

The Role
We're looking for a Senior UX/Product Designer to lead the design of our merchant-facing dashboard and onboarding experience. You'll own the full design lifecycle from research through to production, work directly with our Head of Product and engineering leads, and help mature our nascent design system.

What You'll Do
- Lead UX research and design for our merchant dashboard: analytics, payouts, reconciliation, and KYC flows
- Evolve and maintain our Figma-based design system, ensuring consistency across web and mobile
- Run discovery workshops and usability testing with merchants across SEA
- Collaborate daily with product managers and engineers in an agile squad
- Present design rationale and research findings to founders and investors
- Mentor a junior designer joining the team in Q3

What We're Looking For
- 5+ years of UX/product design experience, ideally in fintech or payments
- Strong portfolio demonstrating complex workflow design and measurable outcomes
- Expert in Figma; experience with Protopie or Framer a plus
- Comfortable with both qualitative research (user interviews, usability testing) and quantitative signals (analytics, funnel data)
- Experience building or contributing to a design system at scale
- Strong communication skills for both technical and non-technical audiences
- Familiarity with AI-assisted design tools is a nice-to-have

What We Offer
- Competitive salary + equity
- Hybrid work (3 days in office, Orchard Road HQ)
- Annual learning budget of SGD 3,000
- Fast-moving, low-bureaucracy environment`

export const DEMO_COMPANY = {
  companyName: 'PaySprint',
  companyLocation: 'Singapore',
  companyUrl: 'https://paysprint.example', // reserved domain: never a real company, so the brief skips web research
  roleTitle: 'Senior UX/Product Designer',
}

// Short label for banners. The full resume text is served by GET /api/v1/demo-resume
// so the preview always matches what the backend analyses.
export const DEMO_PROFILE_LABEL = 'Sarah Tan, UX Designer'
