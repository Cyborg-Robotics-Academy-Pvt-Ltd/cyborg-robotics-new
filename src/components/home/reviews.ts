export interface Review {
  readonly id: number;
  readonly author: string;
  readonly timeAgo: string;
  readonly rating: number;
  readonly text: string;
  readonly role?: "Student" | "Local Guide";
}

export const ALL_REVIEWS: readonly Review[] = [
  { id: 1, author: "shruti virmani", timeAgo: "6 months ago", rating: 5, text: "My daughter has been studying with Cyborg Robotics Academy for several years and recently moved to their Kharadi branch in Pune. She is having a wonderful experience! The owners are incredibly supportive, and the quality of education is excellent. Highly recommended for young innovators!" },
  { id: 2, author: "Jyoti Chavan", timeAgo: "a year ago", rating: 5, text: "My son has been learning at Cyborg Robotics and really enjoys his classes. The faculty is very supportive and ensures that every child understands the concepts well. It’s a great place for kids to explore and develop an interest in robotics." },
  { id: 3, author: "Jagpreet Kaur Pannu", timeAgo: "a year ago", rating: 5, role: "Local Guide", text: "My son has been learning at Cyborg for more than a year now. The teachers, the mentors & all the staff is extremely helpful. My child loves going to Cyborg due to the playful learning & encouraging environment." },
  { id: 4, author: "aarti Shah", timeAgo: "a year ago", rating: 5, text: "The owner and the trainers at Cyborg Academy are really star people. We had a fantastic experience with them in last couple of years. My child got tremendous improvement and knowledge in coding like developing an app or designing a game." },
  { id: 5, author: "ankita choudhary", timeAgo: "a year ago", rating: 5, text: "My son joined Cyborg Robotics academy 2 years ago. The teachers and the staff here are extremely skilled and supportive. They assign the courses as per the child's interest and capabilities. My son really enjoys the classes and has completed various courses successfully. I am very happy with his performance." },
  { id: 6, author: "pushkar achalkar", timeAgo: "a year ago", rating: 5, text: "The class have a unique and personalised approach to teach kids and make the kid ready in electronics and robotics. The teachers are very good and match the speed as per student." },
  { id: 7, author: "Zaric Makhani", timeAgo: "2 years ago", rating: 5, text: "I recently had the pleasure of attending the Cyborg Robotics Academy, and I can..." },
  { id: 8, author: "Mansi Chandra", timeAgo: "7 months ago", rating: 5, text: "My son loves coming for the robotics classes and has become more curious to learn about the way machines work! Thanks to the mentors for building curiosity and engaging kids!" },
  { id: 9, author: "Shrinivas Chavan", timeAgo: "a year ago", rating: 5, role: "Local Guide", text: "My son is learning at Cyborg Robotics, and we’re very happy with the experience. The faculty is very supportive and encouraging, helping students learn robotics in a fun and practical way." },
  { id: 10, author: "Arati J", timeAgo: "a year ago", rating: 5, text: "My son has been coming here for couple of months. He enjoys coming here, every time he is learning new things. The coaches here are really helpful and make the learning more fun." },
  { id: 11, author: "Pratima Thakur", timeAgo: "a year ago", rating: 5, text: "Best STEM experience for students. Experiential learning with multi-level courses." },
  { id: 12, author: "Janhavi Vora", timeAgo: "a year ago", rating: 5, text: "My daughter has been going to cyborg for over a year now and is really enjoying herself. The teachers are friendly and welcoming." },
  { id: 13, author: "Shailee Desai", timeAgo: "2 years ago", rating: 5, text: "The way cyborg team teach coding and EV 3 projects are really helping my child interest in this subject. They are giving 1:1 attention and encourage child to build up creative skills. Enhancing his learning potential in coding skills and mechanisms. I strongly recommend Cyborg team. Thank you!" },
  { id: 14, author: "Irfan Haslani", timeAgo: "5 years ago", rating: 5, text: "One of my friends son attended a course at Cyborg. The course was phenomenal and is designed such that even beginners can get a good grasp on the content that is made available. Highly recommended." },
  { id: 15, author: "MIRAI CHOUDHARI", timeAgo: "a year ago", rating: 5, role: "Student", text: "I have been learning with Cyborg for quite a while, and I have learned a lot. The teachers are so helpful, really good at teaching, friendly, and overall just awesome." },
  { id: 16, author: "Avinash Modi", timeAgo: "a year ago", rating: 5, text: "Great classes conducted. My kid really enjoys attending them. Sirjana was really great and friendly." },
  { id: 17, author: "Hemlata Pawar", timeAgo: "6 years ago", rating: 5, text: "My kids have been taking sessions at Cyborg. The sessions are very well conducted and ensure that the kids follow what they are taught. My kids love these sessions." },
  { id: 18, author: "urmi Sheth", timeAgo: "6 years ago", rating: 5, text: "The academy is run by young experts in their field! What I like about the trainers is their patience and one on one attention given to the students. Overall, a very happy experience!" },
  { id: 19, author: "Farzana Diwane", timeAgo: "6 years ago", rating: 5, text: "My experience in Cyborg Robotics Academy has been amazing. The teachers clear all the doubts of all the children clearly. They also pay extra attention to the children." },
  { id: 20, author: "a. s.", timeAgo: "6 years ago", rating: 5, text: "You guy's are doing a great job... For the future of children and this country... Great place for a child to learn..." },
  { id: 21, author: "FEROZ BHAMANI", timeAgo: "2 years ago", rating: 5, text: "It's awesome experience.. my kid is enjoying a lot... Staff is well trained..." },
  { id: 22, author: "Shweta Chaugule", timeAgo: "11 months ago", rating: 5, text: "Perfect place for robotics for all ages" },
  { id: 23, author: "Krati sahay", timeAgo: "6 years ago", rating: 5, text: "Great place to get your kids introduced to robotics." },
];

export const FEATURED_IDS = [4, 13, 5, 6, 1, 3, 9, 8, 15] as const;

export const FEATURED: readonly Review[] = FEATURED_IDS.map((id) => {
  const review = ALL_REVIEWS.find((item) => item.id === id);
  if (!review) throw new Error(`Unknown review id ${id}`);
  return review;
});
