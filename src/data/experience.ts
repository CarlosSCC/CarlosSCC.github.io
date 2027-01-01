export interface ExperienceRole {
  title: string;
  company: string;
  start: string;
  end: string;
  impacts: string[];
}

export const roles: ExperienceRole[] = [
  {
    title: 'Senior CloudOps & Platform Engineer',
    company: 'Insulet',
    start: '2025-03',
    end: '2026-08',
    impacts: [
      'Cut non-production AWS spend from roughly $2M to $300K per month by standardizing security-compliant Terraform templates and mentoring teams to adopt them.',
      'Built golden AMI pipelines and private connectivity for GitHub runners, and launched a self-service operations platform for operations users.',
    ],
  },
  {
    title: 'Senior Software & Release Engineer',
    company: 'Insulet',
    start: '2023-09',
    end: '2025-03',
    impacts: [
      'Co-designed and scaled a Python/EKS/GitHub load-testing framework and applied CI/CD practices, reducing feature delivery to production from 5 days to 2.',
      'Led the design and rollout of a new deployment pipeline for core microservices, and mentored engineers and teams on system design.',
    ],
  },
  {
    title: 'Senior Python Engineer',
    company: 'Globant',
    start: '2020-11',
    end: '2023-09',
    impacts: [
      'Built a near-real-time security and compliance framework across 500+ AWS accounts and 15 regions, with an event-driven pipeline handling surges of 100K+ events/min.',
      'Modularized the framework with Jinja templates so more teams could add Config rules without new infrastructure, and built internal Python SDKs for teams without client libraries.',
    ],
  },
  {
    title: 'Technical Solutions Lead',
    company: 'Flex',
    start: '2018-05',
    end: '2020-11',
    impacts: [
      'Architected a negotiation platform unifying distributed data sources behind a single API with role-based views, and led its global rollout with a cross-functional team.',
    ],
  },
  {
    title: 'Full Stack Python Engineer',
    company: 'Flex',
    start: '2016-05',
    end: '2018-05',
    impacts: [
      'Replaced legacy reporting tools with an on-demand engine that cut negotiation document generation from 18 hours to 3.',
      'Built a Django application with Azure ML forecasting and designed a Snowflake warehouse architecture for quotation analytics.',
    ],
  },
  {
    title: 'Systems Engineer Trainee',
    company: 'Flex',
    start: '2015-08',
    end: '2016-05',
    impacts: ['Automated flex-hosts application deployments and log analysis, improving system accuracy.'],
  },
  {
    title: 'Software Engineer Trainee',
    company: 'Sidel',
    start: '2014-11',
    end: '2015-08',
    impacts: [
      'Automated sales quoting with VBA, C#, and SQL Server, replacing a manual process for the business.',
    ],
  },
];

export const skillGroups = [
  {
    label: 'Languages & frameworks',
    items: ['Python', 'Next.js'],
  },
  {
    label: 'Cloud & infrastructure',
    items: ['AWS', 'Azure', 'Terraform'],
  },
  {
    label: 'Practices',
    items: [
      'Event-driven architecture',
      'CI/CD (GitHub, GitLab CI)',
      'Load testing',
      'DORA metrics',
      'OKRs',
      'Security automation',
    ],
  },
  {
    label: 'Engineering principles',
    items: ['OOP', 'Concurrent programming', 'SOLID', 'GRASP', 'CUPID'],
  },
];

export const education = {
  degree: 'Cybernetic and Computer Systems Engineer',
  institution: 'Universidad Marista de Guadalajara',
  start: '2011-06',
  end: '2016-06',
};

export const certification = {
  name: 'AWS Certified Solutions Architect – Associate',
  start: '2022-08',
  end: '2025-08',
};
