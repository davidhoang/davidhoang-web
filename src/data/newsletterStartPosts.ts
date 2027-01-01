/** Free “Start here” posts (metadata synced from proofofconcept.pub). */
export type NewsletterStartPost = {
  title: string;
  href: string;
  subtitle: string;
  coverImageUrl: string;
  /** Post is readable after free Substack signup, not fully open on the web. */
  requiresFreeSignup?: boolean;
};

export const NEWSLETTER_START_POSTS: NewsletterStartPost[] = [
  {
    title: 'Training design senses',
    href: 'https://www.proofofconcept.pub/p/training-design-senses',
    subtitle: 'Issue 307: Why good design judgment must be trained',
    coverImageUrl:
      'https://substackcdn.com/image/fetch/$s_!CLvh!,w_600,c_limit,f_auto,q_auto:good,fl_progressive:steep/https%3A%2F%2Fsubstack-post-media.s3.amazonaws.com%2Fpublic%2Fimages%2Fc3715850-f958-43ee-b126-f7d82fb1bdae_2000x1406.jpeg',
    requiresFreeSignup: true,
  },
  {
    title: 'When everyone can build anything',
    href: 'https://www.proofofconcept.pub/p/when-everyone-can-build-anything',
    subtitle: 'Issue 233: What happens when the price of building software goes to zero?',
    coverImageUrl:
      'https://substackcdn.com/image/fetch/$s_!AWyS!,w_600,c_limit,f_auto,q_auto:good,fl_progressive:steep/https%3A%2F%2Fsubstack-post-media.s3.amazonaws.com%2Fpublic%2Fimages%2F9b1f03e3-7297-4b0b-9886-20c5b12a7d8d_2000x1406.heic',
  },
  {
    title: 'How Product Discovery changes with AI',
    href: 'https://www.proofofconcept.pub/p/how-product-discovery-changes-with',
    subtitle: 'Issue 283: Understanding the new uncertainty to de-risk',
    coverImageUrl:
      'https://substackcdn.com/image/fetch/$s_!G3ri!,w_600,c_limit,f_auto,q_auto:good,fl_progressive:steep/https%3A%2F%2Fsubstack-post-media.s3.amazonaws.com%2Fpublic%2Fimages%2Ff887133a-e2c1-4439-925b-8c2386ffaaa2_2000x1406.jpeg',
  },
  {
    title: 'Skills are the new currency',
    href: 'https://www.proofofconcept.pub/p/skills-are-the-new-currency',
    subtitle: 'Issue 241: Licensing human capability and intelligence',
    coverImageUrl:
      'https://substackcdn.com/image/fetch/$s_!2-hx!,w_600,c_limit,f_auto,q_auto:good,fl_progressive:steep/https%3A%2F%2Fsubstack-post-media.s3.amazonaws.com%2Fpublic%2Fimages%2F1e796c2b-e20e-418c-b0a5-f433c5c047d1_3840x2700.heic',
  },
  {
    title: 'Forward deployed designer',
    href: 'https://www.proofofconcept.pub/p/forward-deployed-designer',
    subtitle: 'Issue 288: Go to the problem',
    coverImageUrl:
      'https://substackcdn.com/image/fetch/$s_!jmgv!,w_600,c_limit,f_auto,q_auto:good,fl_progressive:steep/https%3A%2F%2Fsubstack-post-media.s3.amazonaws.com%2Fpublic%2Fimages%2Fc6b708e0-f612-4ffe-b131-18eb9804acbf_2000x1406.jpeg',
    requiresFreeSignup: true,
  },
  {
    title: 'Personal Knowledge Management saved my career',
    href: 'https://www.proofofconcept.pub/p/personal-knowledge-management-saved',
    subtitle: 'Issue 254: Knowledge management that accommodates your needs',
    coverImageUrl:
      'https://substackcdn.com/image/fetch/$s_!f6P_!,w_600,c_limit,f_auto,q_auto:good,fl_progressive:steep/https%3A%2F%2Fsubstack-post-media.s3.amazonaws.com%2Fpublic%2Fimages%2F61a14540-dac9-408c-a583-d0084a570d7c_2200x440.png',
  },
  {
    title: 'Design Systems are now Inference Systems',
    href: 'https://www.proofofconcept.pub/p/design-systems-are-now-inference',
    subtitle: 'Issue 295: From prescriptive patterns to adaptive parameters',
    coverImageUrl:
      'https://substackcdn.com/image/fetch/$s_!iSCP!,w_600,c_limit,f_auto,q_auto:good,fl_progressive:steep/https%3A%2F%2Fsubstack-post-media.s3.amazonaws.com%2Fpublic%2Fimages%2F1156d4a4-5dba-429f-8d9d-c74d18ab46da_2000x1406.jpeg',
    requiresFreeSignup: true,
  },
  {
    title: 'Strategy is compressing',
    href: 'https://www.proofofconcept.pub/p/strategy-is-compressing',
    subtitle: 'Issue 240: New tooling changes where strategy is important',
    coverImageUrl:
      'https://substackcdn.com/image/fetch/$s_!iyl7!,w_600,c_limit,f_auto,q_auto:good,fl_progressive:steep/https%3A%2F%2Fsubstack-post-media.s3.amazonaws.com%2Fpublic%2Fimages%2F6247a9a4-2097-490e-a37c-79ba8dfb19d4_2000x1406.heic',
  },
  {
    title: "What's next for design tools",
    href: 'https://www.proofofconcept.pub/p/design-toolings-future',
    subtitle: "Issue 257: Figma's IPO marks a huge milestone. What now?",
    coverImageUrl:
      'https://substackcdn.com/image/fetch/$s_!SIaE!,w_600,c_limit,f_auto,q_auto:good,fl_progressive:steep/https%3A%2F%2Fsubstack-post-media.s3.amazonaws.com%2Fpublic%2Fimages%2F32799bd1-4448-41e7-ae16-b796d4f1bb21_3840x2700.jpeg',
  },
];