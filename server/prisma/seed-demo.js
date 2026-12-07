// Seeds a small demo catalogue: skills, career roles and multiple-choice assessments,
// so a fresh installation has something to click through.
// Safe to re-run: anything that already exists (matched by name or title) is left as is
// and never overwritten. Run with: npm run seed:demo
const prisma = require("../src/lib/prisma");

// name -> [category, type]. Types match the Skills page options.
const SKILLS = {
  JavaScript: ["Frontend", "Technical skill"],
  React: ["Frontend", "Technical skill"],
  "Node.js": ["Backend", "Technical skill"],
  SQL: ["Database", "Technical skill"],
  Git: ["Tools", "Tool/platform"],
  Communication: ["Professional", "Soft skill"],
};

// Categories match the Career Roles page options. Required level is "Intermediate",
// the same as roles created from the admin page.
const CAREER_ROLES = [
  {
    name: "Frontend Developer",
    category: "Software development",
    description: "Builds the parts of web applications that users see and interact with.",
    skills: ["JavaScript", "React", "Git", "Communication"],
  },
  {
    name: "Backend Developer",
    category: "Software development",
    description: "Builds the servers, APIs and databases that power web applications.",
    skills: ["JavaScript", "Node.js", "SQL", "Git"],
  },
  {
    name: "Full Stack Developer",
    category: "Software development",
    description: "Works across both the frontend and the backend of web applications.",
    skills: ["JavaScript", "React", "Node.js", "SQL", "Git"],
  },
  {
    name: "Data Analyst",
    category: "Data & analytics",
    description: "Turns data into insights that help a business make decisions.",
    skills: ["SQL", "Communication"],
  },
];

// Each question: [text, options, correct answer]. The correct answer must be one of the options.
const ASSESSMENTS = [
  {
    skill: "JavaScript",
    title: "JavaScript Fundamentals",
    description: "Variables, types, functions and arrays in modern JavaScript.",
    difficulty: "Beginner",
    questions: [
      ["Which keyword declares a variable that cannot be reassigned?", ["var", "let", "const", "static"], "const"],
      ["What does typeof null return?", ['"null"', '"object"', '"undefined"', '"number"'], '"object"'],
      ["Which array method returns a new array with the results of calling a function on every element?", ["forEach", "map", "push", "splice"], "map"],
      ["What is the result of 2 + \"2\" in JavaScript?", ["4", '"22"', "NaN", "An error"], '"22"'],
      ["Which operator checks both value and type equality?", ["=", "==", "===", "!="], "==="],
    ],
  },
  {
    skill: "React",
    title: "React Basics",
    description: "Components, props, state and hooks.",
    difficulty: "Beginner",
    questions: [
      ["Which hook adds local state to a function component?", ["useEffect", "useState", "useRef", "useMemo"], "useState"],
      ["How does a parent component pass data to a child component?", ["Through props", "Through state", "Through the DOM", "Through CSS"], "Through props"],
      ["What should each item in a rendered list have so React can track it?", ["A unique key prop", "An id attribute", "A ref", "A className"], "A unique key prop"],
      ["When does an effect with an empty dependency array ([]) run?", ["On every render", "Only after the first render", "Never", "Only when props change"], "Only after the first render"],
      ["What syntax lets you write HTML-like markup inside JavaScript in React?", ["JSX", "JSON", "SQL", "XML"], "JSX"],
    ],
  },
  {
    skill: "Node.js",
    title: "Node.js Essentials",
    description: "Modules, npm, async code and Express basics.",
    difficulty: "Intermediate",
    questions: [
      ["Which file lists a Node.js project's dependencies?", ["package.json", "node.config", "index.js", ".env"], "package.json"],
      ["Which built-in module is used to work with files?", ["http", "fs", "path", "os"], "fs"],
      ["In Express, which method registers a handler for GET requests?", ["app.get()", "app.fetch()", "app.read()", "app.listen()"], "app.get()"],
      ["What does the await keyword do?", ["Pauses an async function until a promise settles", "Creates a new thread", "Stops the whole program", "Repeats a function"], "Pauses an async function until a promise settles"],
      ["Which command installs the packages listed in package.json?", ["npm install", "node install", "npm start", "npm build"], "npm install"],
    ],
  },
  {
    skill: "SQL",
    title: "SQL Querying",
    description: "Selecting, filtering, joining and grouping data.",
    difficulty: "Beginner",
    questions: [
      ["Which statement retrieves rows from a table?", ["GET", "SELECT", "FETCH", "READ"], "SELECT"],
      ["Which clause filters rows before they are grouped?", ["WHERE", "HAVING", "ORDER BY", "LIMIT"], "WHERE"],
      ["Which join returns only rows that have a match in both tables?", ["INNER JOIN", "LEFT JOIN", "FULL JOIN", "CROSS JOIN"], "INNER JOIN"],
      ["Which function counts the number of rows?", ["SUM()", "COUNT()", "TOTAL()", "NUM()"], "COUNT()"],
      ["Which keyword sorts the results of a query?", ["SORT BY", "GROUP BY", "ORDER BY", "ARRANGE BY"], "ORDER BY"],
    ],
  },
  {
    skill: "Git",
    title: "Git Version Control",
    description: "Commits, branches and working with remotes.",
    difficulty: "Beginner",
    questions: [
      ["Which command records staged changes in the repository?", ["git push", "git commit", "git add", "git save"], "git commit"],
      ["Which command creates a new branch and switches to it?", ["git branch -d", "git switch -c", "git merge", "git init"], "git switch -c"],
      ["What does git pull do?", ["Fetches from a remote and merges into the current branch", "Deletes the remote branch", "Uploads local commits", "Undoes the last commit"], "Fetches from a remote and merges into the current branch"],
      ["Which file tells Git which files to ignore?", [".gitignore", ".gitconfig", ".gitkeep", "README.md"], ".gitignore"],
      ["Which command shows which files have changed?", ["git log", "git status", "git show", "git diff --stat-only"], "git status"],
    ],
  },
];

async function seedSkills() {
  const ids = {};
  for (const [name, [category, type]] of Object.entries(SKILLS)) {
    const existing = await prisma.skill.findUnique({ where: { name } });
    if (existing) {
      console.log(`- skill ${name}: already exists, left as is`);
      ids[name] = existing.id;
      continue;
    }
    ids[name] = (await prisma.skill.create({ data: { name, category, type } })).id;
    console.log(`+ skill ${name}`);
  }
  return ids;
}

async function seedCareerRoles(skillIds) {
  for (const role of CAREER_ROLES) {
    if (await prisma.careerRole.findUnique({ where: { name: role.name } })) {
      console.log(`- career role ${role.name}: already exists, left as is`);
      continue;
    }
    await prisma.careerRole.create({
      data: {
        name: role.name,
        category: role.category,
        description: role.description,
        skills: { create: role.skills.map((s) => ({ skillId: skillIds[s], requiredLevel: "Intermediate" })) },
      },
    });
    console.log(`+ career role ${role.name} (${role.skills.length} skills)`);
  }
}

async function seedAssessments(skillIds) {
  for (const a of ASSESSMENTS) {
    if (await prisma.assessment.findFirst({ where: { title: a.title } })) {
      console.log(`- assessment ${a.title}: already exists, left as is`);
      continue;
    }
    for (const [text, options, correct] of a.questions) {
      if (!options.includes(correct)) throw new Error(`${a.title}: answer for "${text}" isn't one of its options`);
    }
    await prisma.assessment.create({
      data: {
        skillId: skillIds[a.skill],
        title: a.title,
        description: a.description,
        difficulty: a.difficulty,
        type: "MCQ",
        durationMinutes: 10,
        passingScore: 70,
        questions: {
          create: a.questions.map(([questionText, options, correctAnswer], position) => ({
            questionText,
            type: "MCQ",
            options,
            correctAnswer,
            position,
          })),
        },
      },
    });
    console.log(`+ assessment ${a.title} (${a.questions.length} questions)`);
  }
}

seedSkills()
  .then(async (skillIds) => {
    await seedCareerRoles(skillIds);
    await seedAssessments(skillIds);
  })
  .then(() => console.log("Demo seed done."))
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
