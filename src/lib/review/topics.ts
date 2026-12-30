import type { PointCategory, Priority, ProjectType, TopicId } from './types';

export interface TopicText {
  label: string;
  /** What happens if nobody asks and the builder guesses. */
  ifGuessed: string;
  question: string;
  choices: [string, string, string];
}

export const TOPIC_CATEGORY: Record<TopicId, PointCategory> = {
  project_type: 'deliverables', deliverable: 'deliverables', scope_size: 'deliverables', file_formats: 'deliverables', duration: 'deliverables',
  main_job: 'features', feature: 'features', accounts: 'features', payments: 'features', delivery: 'features', integrations: 'features', languages: 'features', platforms: 'features',
  constraint: 'constraints', look: 'constraints', budget: 'constraints', audience: 'constraints', finished_when: 'constraints',
  revisions: 'constraints', usage_rights: 'constraints', data_source: 'constraints', hosting: 'responsibilities',
  launch_date: 'dates', content_owner: 'responsibilities', approver: 'responsibilities', maintenance: 'responsibilities',
};

/** Topics a message can mention many times. Every other topic has one answer. */
export const MANY_PER_REQUEST: ReadonlySet<TopicId> = new Set(['feature', 'deliverable', 'constraint', 'integrations']);

export const PROJECT_TYPE_LABEL: Record<ProjectType, string> = {
  website: 'Website', online_store: 'Online store', mobile_app: 'Mobile app', web_app: 'Web app', design: 'Design',
  video: 'Video', marketing: 'Marketing', automation: 'Automation or data work', other: 'Project',
};

const DEFAULT_TEXT: Record<TopicId, TopicText> = {
  project_type: { label: 'Type of project', ifGuessed: 'You could price and plan the wrong thing.', question: 'What exactly do you want made?', choices: ['A website', 'A mobile app', 'A design'] },
  deliverable: { label: 'What will be delivered', ifGuessed: 'The client may expect more files or pages than you priced.', question: 'What exactly should I hand over at the end?', choices: ['The finished work only', 'The finished work and the source files', 'The finished work, source files and a short guide'] },
  scope_size: { label: 'Amount of work', ifGuessed: 'The client may expect more than you priced.', question: 'How many do you need in total?', choices: ['1', '2 to 5', 'More than 5'] },
  file_formats: { label: 'File formats', ifGuessed: 'The client may not be able to open or print what you send.', question: 'Where will you use the files?', choices: ['Online only', 'Print only', 'Both online and print'] },
  duration: { label: 'Length', ifGuessed: 'A 30-second video and a 3-minute video take very different amounts of work.', question: 'How long should the video be?', choices: ['Up to 30 seconds', '30 to 60 seconds', '1 to 3 minutes'] },
  main_job: { label: 'Main job', ifGuessed: 'You could build something that looks right but does not do what the client needs.', question: 'What should visitors be able to do?', choices: ['Read about us and contact us', 'Order or book online', 'See our work or products'] },
  feature: { label: 'Feature', ifGuessed: 'A feature the client expects could be missing at delivery.', question: 'Which features must it have on day one?', choices: ['Only the ones in my message', 'I will send a list', 'Please suggest, and I will approve'] },
  accounts: { label: 'Who logs in', ifGuessed: 'Logins, roles and password resets can double the work.', question: 'Who needs to log in?', choices: ['Nobody', 'Only our team', 'Customers and our team'] },
  payments: { label: 'Taking payments', ifGuessed: 'Payment setup needs the client’s bank papers and can delay the launch by weeks.', question: 'How should customers pay?', choices: ['Online by card or UPI', 'Cash on delivery only', 'Both'] },
  delivery: { label: 'Delivery', ifGuessed: 'Delivery charges and tracking are often discovered only after launch.', question: 'How will orders be delivered?', choices: ['Our own delivery', 'A courier company', 'Customers pick up'] },
  integrations: { label: 'Other tools to connect', ifGuessed: 'Connecting another tool late can break what you already built.', question: 'Does it need to connect to any tool you already use?', choices: ['No', 'Yes, WhatsApp or email', 'Yes, our billing or stock system'] },
  languages: { label: 'Languages', ifGuessed: 'Every extra language means more text to write and check.', question: 'Which languages should it be in?', choices: ['English only', 'English and Hindi', 'English and one regional language'] },
  platforms: { label: 'Where it must run', ifGuessed: 'It may not work on the device the client really uses.', question: 'Where should it run?', choices: ['On phones', 'On computers', 'Both'] },
  constraint: { label: 'Limit or rule', ifGuessed: 'You could break a rule the client thought was obvious.', question: 'Is there anything it must not do?', choices: ['No', 'Yes, I will list it', 'Not sure yet'] },
  look: { label: 'Look and style', ifGuessed: 'The first draft gets rejected because you pictured different things.', question: 'Which look is closest to what you want?', choices: ['Clean and minimal', 'Bold and colourful', 'Like an example I will send'] },
  budget: { label: 'Budget', ifGuessed: 'You can spend hours on a quote the client was never going to accept.', question: 'What budget do you have in mind?', choices: ['Up to ₹10,000', '₹10,000 to ₹30,000', 'More than ₹30,000'] },
  audience: { label: 'Who it is for', ifGuessed: 'The words and style can miss the people it is meant for.', question: 'Who is it mainly for?', choices: ['New customers', 'Existing customers', 'Our own team'] },
  finished_when: { label: 'What counts as finished', ifGuessed: 'The client can keep asking for changes, because nobody agreed when the work is done.', question: 'What must be true for you to call it finished?', choices: ['Everything on the agreed list works', 'It is live and I have approved it', 'It is live and has run for a week without problems'] },
  revisions: { label: 'Rounds of changes', ifGuessed: 'Without a number, small changes never stop.', question: 'How many rounds of changes should the price include?', choices: ['1 round', '2 rounds', '3 rounds'] },
  usage_rights: { label: 'Who owns the final files', ifGuessed: 'A disagreement over ownership can appear after you are paid.', question: 'Do you need full ownership of the final files?', choices: ['Yes, full ownership', 'Only the right to use them', 'Not sure, please explain'] },
  data_source: { label: 'Where the data comes from', ifGuessed: 'If the data is messy or missing, the whole plan changes.', question: 'Where is the data today?', choices: ['In Excel or Google Sheets', 'In a system we use', 'On paper or in chats'] },
  hosting: { label: 'Domain and hosting', ifGuessed: 'The launch can stop because nobody bought the domain.', question: 'Who sets up and pays for the domain and hosting?', choices: ['I already have them', 'You set them up and I pay', 'I need advice'] },
  launch_date: { label: 'Launch date', ifGuessed: 'You may plan three weeks while the client expects three days.', question: 'When do you need it live?', choices: ['Within 1 week', 'In 2 to 3 weeks', 'In about a month'] },
  content_owner: { label: 'Photos and text', ifGuessed: 'Most waiting happens here. Work stops until somebody sends the photos and text.', question: 'Who provides the photos and text?', choices: ['I will send everything', 'I send photos, you write the text', 'You arrange both'] },
  approver: { label: 'Who approves the work', ifGuessed: 'A new person can appear at the end and ask for changes.', question: 'Who gives the final approval?', choices: ['Only me', 'Me and one more person', 'Our whole team'] },
  maintenance: { label: 'Help after launch', ifGuessed: 'The client may expect free fixes forever.', question: 'Do you want help after it is live?', choices: ['No', 'Yes, for the first month', 'Yes, every month'] },
};

interface ChecklistItem {
  topic: TopicId;
  priority: Priority;
  text?: Partial<TopicText>;
}

const item = (topic: TopicId, priority: Priority, text?: Partial<TopicText>): ChecklistItem => ({ topic, priority, text });

/** The decisions every project of this type needs before anyone can quote a price, most important first. */
export const CHECKLISTS: Record<ProjectType, ChecklistItem[]> = {
  website: [
    item('main_job', 'critical'), item('launch_date', 'critical'),
    item('scope_size', 'critical', { label: 'Page count', ifGuessed: 'A 3-page job and a 10-page job have very different prices.', question: 'How many pages do you need?', choices: ['1 long page', '3 to 5 pages', '6 to 10 pages'] }),
    item('look', 'important'), item('content_owner', 'important'), item('finished_when', 'important'), item('budget', 'important'),
    item('hosting', 'optional'),
  ],
  online_store: [
    item('scope_size', 'critical', { label: 'Number of products', ifGuessed: 'Adding 20 products and adding 500 products are different jobs.', question: 'How many products will you sell at launch?', choices: ['Up to 20', '20 to 100', 'More than 100'] }),
    item('payments', 'critical'), item('launch_date', 'critical'),
    item('content_owner', 'important', { label: 'Product photos and details', question: 'Who provides the product photos and descriptions?' }),
    item('look', 'important'), item('finished_when', 'important'), item('budget', 'important'),
    item('delivery', 'optional'),
    item('hosting', 'optional'),
  ],
  mobile_app: [
    item('main_job', 'critical', { question: 'What is the one thing a user must be able to do in the app?', choices: ['Order or book something', 'Track or manage something', 'Learn or watch something'] }),
    item('platforms', 'critical', { label: 'Phones it must run on', ifGuessed: 'Building for Android and iPhone can cost far more than building for one.', question: 'Which phones should the app run on?', choices: ['Android only', 'iPhone only', 'Both'] }),
    item('launch_date', 'critical'),
    item('accounts', 'important'),
    item('look', 'important'), item('finished_when', 'important'), item('budget', 'important'),
    item('hosting', 'optional', { label: 'App store accounts', ifGuessed: 'The app is ready but cannot be published, because nobody has a store account.', question: 'Who has the app store accounts?', choices: ['I have them', 'You set them up in my name', 'I need advice'] }),
  ],
  web_app: [
    item('main_job', 'critical', { question: 'What is the main task people will do in it?', choices: ['Enter and track records', 'Book or order something', 'See reports'] }),
    item('accounts', 'critical'), item('launch_date', 'critical'),
    item('data_source', 'important'), item('finished_when', 'important'), item('budget', 'important'), item('look', 'important'),
    item('hosting', 'optional'),
  ],
  design: [
    item('look', 'critical'),
    item('scope_size', 'critical', { label: 'Number of designs', ifGuessed: 'The client may expect three options when you priced one.', question: 'How many designs or options do you want?', choices: ['1 final design', '2 to 3 options to choose from', 'More than 3 options'] }),
    item('launch_date', 'critical', { label: 'Delivery date', question: 'When do you need the final files?' }),
    item('file_formats', 'important', { label: 'Where it will be used', ifGuessed: 'A shop sign and an Instagram picture need different files.' }), item('revisions', 'important'),
    item('finished_when', 'important', { choices: ['I approve one of the options', 'I approve after the agreed changes', 'Our team votes on it'] }),
    item('budget', 'important'), item('usage_rights', 'optional'),
  ],
  video: [
    item('duration', 'critical'),
    item('content_owner', 'critical', { label: 'Footage and script', ifGuessed: 'Filming, writing and editing are three separate jobs.', question: 'Who provides the footage and script?', choices: ['I will send both', 'I send footage, you write the script', 'You do everything'] }),
    item('launch_date', 'critical', { label: 'Delivery date', question: 'When do you need the final video?' }),
    item('file_formats', 'important', { label: 'Where it will be shown', ifGuessed: 'A tall video for Reels and a wide video for YouTube are edited differently.', question: 'Where will the video be shown?', choices: ['Instagram or Shorts', 'YouTube or a website', 'Both'] }),
    item('look', 'important'), item('revisions', 'important'), item('budget', 'important'),
  ],
  marketing: [
    item('scope_size', 'critical', { label: 'Amount of work', ifGuessed: 'Ten posts and thirty posts a month are different jobs.', question: 'How many posts do you want each month?', choices: ['Up to 10', '10 to 20', 'More than 20'] }),
    item('platforms', 'critical', { label: 'Which channels', ifGuessed: 'Each extra channel adds work every single week.', question: 'Which channels should we use?', choices: ['Instagram only', 'Instagram and Facebook', 'Instagram, Facebook and LinkedIn'] }),
    item('launch_date', 'critical', { label: 'Start date', question: 'When should we start?', choices: ['This week', 'In 2 weeks', 'Next month'] }),
    item('content_owner', 'important'), item('audience', 'important'), item('approver', 'important'),
    item('finished_when', 'important', { label: 'How we measure success', question: 'What result would make you happy after the first month?', choices: ['Regular posts on time', 'More followers or reach', 'More enquiries or sales'] }),
    item('budget', 'important'),
  ],
  automation: [
    item('data_source', 'critical'),
    item('main_job', 'critical', { question: 'What should happen automatically?', choices: ['Make a report', 'Move data from one place to another', 'Send messages or alerts'] }),
    item('launch_date', 'critical', { label: 'Delivery date', question: 'When do you need it working?' }),
    item('finished_when', 'important', { choices: ['It gives the same result as our manual check', 'It runs on its own for a week', 'I approve a sample'] }),
    item('hosting', 'important', { label: 'Where it runs', ifGuessed: 'A script on your laptop is no use to the client.', question: 'Where should it run?', choices: ['On my computer', 'Online, all the time', 'Inside a tool we already use'] }),
    item('budget', 'important'), item('maintenance', 'optional'),
  ],
  other: [
    item('deliverable', 'critical'), item('launch_date', 'critical', { label: 'Deadline', question: 'When do you need it finished?' }),
    item('scope_size', 'important', { label: 'Size of the job', ifGuessed: 'You cannot price a job without knowing how big it is.', question: 'How big is the job?', choices: ['A few hours of work', 'A few days of work', 'Several weeks of work'] }),
    item('content_owner', 'important', { label: 'What the client provides', question: 'What will you give me to start with?', choices: ['Everything I need', 'Some of it', 'Nothing yet'] }),
    item('finished_when', 'important'), item('budget', 'important'),
  ],
};

export function topicText(projectType: ProjectType, topic: TopicId): TopicText {
  const override = CHECKLISTS[projectType].find((entry) => entry.topic === topic)?.text;
  return { ...DEFAULT_TEXT[topic], ...override };
}

export function topicPriority(projectType: ProjectType, topic: TopicId): Priority {
  return CHECKLISTS[projectType].find((entry) => entry.topic === topic)?.priority ?? 'optional';
}
