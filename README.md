# 🚀 Web-Inter-Prep: Next-Gen AI Interview & DSA Coding Arena

[![Node.js](https://img.shields.io/badge/Node.js-v18+-339933?style=for-the-badge&logo=nodedotjs&logoColor=white)](https://nodejs.org)
[![Express](https://img.shields.io/badge/Express.js-4.21.2-000000?style=for-the-badge&logo=express&logoColor=white)](https://expressjs.com)
[![SQLite](https://img.shields.io/badge/SQLite-better--sqlite3-003B57?style=for-the-badge&logo=sqlite&logoColor=white)](https://github.com/WiseLibs/better-sqlite3)
[![Gemini AI](https://img.shields.io/badge/Google%20Gemini-AI%20Powered-8E75C2?style=for-the-badge&logo=google&logoColor=white)](https://deepmind.google/technologies/gemini/)
[![Render](https://img.shields.io/badge/Deploy-Render-46E3B7?style=for-the-badge&logo=render&logoColor=white)](https://render.com)
[![License](https://img.shields.io/badge/License-MIT-blue.svg?style=for-the-badge)](LICENSE)

An all-in-one, modern interview preparation platform and NeetCode-style DSA coding arena. Built with **Node.js, Express, better-sqlite3, and Bootstrap 5**, powered by **Google Gemini AI** for intelligent real-time interview evaluations and **Judge0 CE / Native Sandboxes** for multi-language code execution.

---

## 📑 Table of Contents

- [Key Features](#-key-features)
- [Tech Stack](#-tech-stack)
- [System Architecture](#-system-architecture)
- [Directory Structure](#-directory-structure)
- [Getting Started](#-getting-started)
  - [Prerequisites](#prerequisites)
  - [Installation](#installation)
  - [Environment Configuration](#environment-configuration)
  - [Running the Application](#running-the-application)
- [Coding Playground & Compiler Engine](#-coding-playground--compiler-engine)
- [Testing](#-testing)
- [Deployment](#-deployment)
- [Roadmap & Contributing](#-roadmap--contributing)
- [License](#-license)

---

## ✨ Key Features

### 💻 1. NeetCode-Style DSA Coding Arena
- **54 Curated High-Frequency Problems** spanning 10 core computer science topics:
  - Arrays & Hashing, Two Pointers, Sliding Window, Stack, Binary Search, Linked List, Trees, Tries, Backtracking, and Graphs.
- **Split-Pane Code Editor**: Dual-pane workspace with Dracula theme powered by CodeMirror, keyboard shortcuts, syntax highlighting, and responsive resizing.
- **Multi-Language Support**: Write, compile, and execute code in **Python 3, JavaScript (Node.js), C++17, C, and Java**.
- **Automated Testcase Runner**: Instant evaluation against public and hidden test cases, edge case validation, memory limits, and runtime measurement.
- **Problem Solving Tracking**: Visual checkmarks, difficulty metrics (Easy / Medium / Hard), problem search, and topic progress bars.

### 🤖 2. AI-Powered Mock Interviews
- **Real-Time Interactive Questioning**: Dynamic interview simulations across Frontend, Backend, System Design, Data Structures, and Behavioral tracks.
- **Gemini-Powered Scoring Rubric**: Instant, detailed analysis of answers evaluating technical correctness, depth, communication clarity, and optimization opportunities.
- **Timed Simulations**: Realistic countdown timers and automated session archiving.

### 🎯 3. AI Career Roadmap Generator
- **Role-Specific Preparation Tracks**: Tailored roadmaps for Software Engineer (SDE), Frontend Specialist, Backend Architect, DevOps/Cloud, and Machine Learning Engineer.
- **Integrated DSA Path**: Directly maps target role competencies to curated coding arena practice sets.

### 🔥 4. Continuous Streak & Activity Tracker
- **Unified Daily Streak Engine**: Automatically records activity when users complete mock interviews or submit correct DSA solutions.
- **Interactive Dashboard**: Real-time progress charts, topic mastery gauges, solve count breakdowns, and recent activity logs.

### 📄 5. AI Resume Builder
- **Targeted Professional Summaries**: Generate high-impact summaries customized to job descriptions.
- **STAR Method Accomplishments**: Transform rough bullet points into quantified, achievement-oriented bullets.
- **Technical Skills Categorization**: Organize skills into Languages, Frameworks, Cloud/Databases, and Tools.

### 🏢 6. Company-Specific Prep & Resources
- Curated question banks and pattern breakdowns for top tech companies (FAANG, Tier-1 startups).
- System design primers, behavioral cheat sheets, and algorithm patterns.

### 🔐 7. Secure Authentication & Session Security
- User registration and login protected with **bcrypt.js** salt hashing.
- **Google OAuth 2.0** one-click authentication.
- Secure HTTP session management with flash messaging.

---

## 🛠️ Tech Stack

| Category | Technology |
| :--- | :--- |
| **Backend Runtime** | Node.js (v18+) with native ES Modules (`"type": "module"`) |
| **Web Framework** | Express.js 4.21 |
| **Database** | SQLite via `better-sqlite3` (synchronous, blazing-fast, WAL mode) |
| **Template Engine** | Nunjucks (Jinja2-compatible templating for Node) |
| **Styling & UI** | Bootstrap 5.3, Custom Dark/Light Accents, FontAwesome 6, Google Fonts (Inter) |
| **In-Browser Editor** | CodeMirror 5 (Dracula Theme, auto-close brackets, fold gutter) |
| **Artificial Intelligence** | Google Gemini API (Gemini 1.5 Flash / Pro) |
| **Code Execution** | Judge0 CE RapidAPI sandbox with seamless local compiler fallback (`child_process`) |
| **Testing** | Node.js Native Test Runner (`node:test`, `node:assert`), Supertest |
| **Deployment** | Render, Docker-ready, cloud PaaS compatible |

---

## 🏛️ System Architecture

```text
┌────────────────────────────────────────────────────────────────────────┐
│                              CLIENT BROWSER                            │
│   Bootstrap 5 UI  │  CodeMirror Dracula  │  Interactive Visuals        │
└───────────────────────────────────┬────────────────────────────────────┘
                                    │ HTTP / REST / JSON
                                    ▼
┌────────────────────────────────────────────────────────────────────────┐
│                        EXPRESS.JS SERVER (server.js)                   │
│   ├── Middleware: Sessions, Flash, Static Assets, Body Parsers         │
│   ├── Nunjucks Template Rendering Engine                               │
│   └── Route Handlers:                                                  │
│       ├── Auth & Google OAuth2 (/login, /register, /auth/google)       │
│       ├── Dashboard & Streaks (/dashboard)                             │
│       ├── NeetCode Arena (/coding, /coding/:topic, /coding/problem/:id)│
│       ├── Mock Interview Engine (/mock-interview, /api/interview/...)  │
│       ├── Career Roadmap & Resume Builder (/career-roadmap, /resume)   │
│       └── Multi-Language Compiler API (/api/code/run, /api/code/submit)│
└───────────────────┬───────────────────────────────┬────────────────────┘
                    │                               │
       Database I/O │                  AI & Sandbox │
                    ▼                               ▼
    ┌──────────────────────────────┐ ┌───────────────────────────────────┐
    │     better-sqlite3 (WAL)     │ │        EXTERNAL SERVICES          │
    │  - Users & Credentials       │ │  ├── Google Gemini API (LLM)      │
    │  - DSA Problems & Solves     │ │  ├── Judge0 CE Sandboxed Runner   │
    │  - Mock Sessions & Attempts  │ │  └── Local Native Compilers       │
    │  - Activity Streaks & Scores │ │      (node, python3, gcc, javac)  │
    └──────────────────────────────┘ └───────────────────────────────────┘
```

---

## 📁 Directory Structure

```text
Web-inter-prep/
├── server.js                   # Main application entry point & API route handlers
├── package.json                # Project metadata, dependencies, and npm scripts
├── package-lock.json           # Locked dependency tree
├── render.yaml                 # Render Blueprint configuration for zero-friction deploy
├── deploy.sh                   # Automated deployment shell script
├── .env.example                # Example environment variables template
├── .gitignore                  # Git ignore rules (node_modules, SQLite DBs, .env)
├── data/
│   ├── dsa_problems.json       # 54 curated DSA problems, testcases & templates
│   └── questions.json          # Interview practice question bank
├── src/
│   ├── db.js                   # SQLite database initialization & migrations
│   └── services/
│       ├── ai.js               # Google Gemini AI prompts & evaluation client
│       └── compiler.js         # Multi-language Judge0 CE & native executor
├── frontend/
│   ├── static/
│   │   ├── css/style.css       # Custom design system, gradients & responsive styling
│   │   ├── js/main.js          # Client-side scripts & animations
│   │   └── favicon.ico         # Application favicon
│   └── templates/              # Nunjucks template files
│       ├── base.html           # Master layout template (navbar, footer, scripts)
│       ├── home.html           # Landing page with hero & feature highlights
│       ├── dashboard.html      # User statistics, streak gauges & progress
│       ├── coding_topics.html  # DSA Topic list & problem table
│       ├── coding_playground.html # NeetCode-style split-pane IDE
│       ├── ai_interview.html   # Live AI-assisted interview interface
│       ├── mock_interview.html # Timed technical & behavioral simulation
│       ├── mock_results.html   # Detailed scorecards & AI recommendations
│       ├── career_roadmap.html # Role-tailored preparation paths
│       ├── resume_builder.html # AI resume generator & bullet refiner
│       ├── company_prep.html   # Company-specific interview guides
│       ├── practice.html       # Standard practice question browser
│       ├── custom_practice.html# Customized practice problem filter
│       ├── resources.html      # Cheatsheets, guides, and resources
│       ├── features.html       # Overview of all platform tools
│       ├── login.html          # Authentication login page
│       ├── register.html       # User sign up page
│       └── errors/             # Error pages (404, 500)
└── tests/
    └── server.test.js          # End-to-end and integration tests
```

---

## 🚀 Getting Started

### Prerequisites

- **Node.js**: v18.0.0 or higher
- **npm**: v9.0.0 or higher
- *(Optional)* **Compilers**: If testing C++, C, or Java locally without Judge0 credentials, ensure `g++` / `gcc` and `javac` are available in your system `$PATH`.

### Installation

1. **Clone the repository**:
   ```bash
   git clone https://github.com/sahilsahanioffical18-ship-it/web-inter-prep.git
   cd web-inter-prep
   ```

2. **Install dependencies**:
   ```bash
   npm install
   ```

### Environment Configuration

Create a `.env` file in the project root based on `.env.example`:

```bash
cp .env.example .env
```

Configure the environment variables according to your needs:

```env
# Server Port (defaults to 8080)
PORT=8080
NODE_ENV=development

# Google OAuth 2.0 (Optional: For Google Sign-In)
GOOGLE_CLIENT_ID=your_google_client_id
GOOGLE_CLIENT_SECRET=your_google_client_secret

# Google Gemini API Key (Required for AI features)
GEMINI_API_KEY=your_gemini_api_key_here

# DSA Coding Playground Compiler (Optional Judge0 CE via RapidAPI)
# Leave blank to use built-in local compilers (Node.js, Python3, GCC, Clang, Javac)
JUDGE0_API_KEY=
JUDGE0_API_HOST=judge0-ce.p.rapidapi.com
```

### Running the Application

- **Development Mode** (with automatic hot-reload via nodemon):
  ```bash
  npm run dev
  ```

- **Production Mode**:
  ```bash
  npm start
  ```

Open your browser and navigate to `http://localhost:8080`.

---

## ⚡ Coding Playground & Compiler Engine

The DSA playground supports executing code across 5 programming languages:

| Language | Identifier | Default Execution Environment |
| :--- | :--- | :--- |
| **Python** | `python` | Native `python3` or Judge0 CE Python 3 |
| **JavaScript** | `javascript` | Native `node` or Judge0 CE Node.js |
| **C++** | `cpp` | Native `g++ -O2` or Judge0 CE C++ (GCC 9.2.0) |
| **C** | `c` | Native `gcc -O2` or Judge0 CE C (GCC 9.2.0) |
| **Java** | `java` | Native `javac` / `java` or Judge0 CE Java (OpenJDK 13) |

> **Hybrid Execution:**
> - If `JUDGE0_API_KEY` is set, all execution runs securely inside isolated cloud containers via the Judge0 CE API.
> - If `JUDGE0_API_KEY` is omitted, the engine automatically delegates to secure, local native sandbox processes with standard I/O redirection and execution timeouts.

---

## 🧪 Testing

The test suite runs using the built-in Node.js test runner and Supertest. It verifies route availability, authentication boundaries, user session flows, problem submission, and compiler execution:

```bash
npm test
```

Expected output:
```text
✔ Public Routes return 200 OK
✔ Protected Routes redirect to /login when unauthenticated
✔ User registration, login, and dashboard flow
✔ Coding Arena topics and problem playground
✔ Multi-language code execution via /api/code/run
✔ Code submission and problem solve tracking
✔ Career Roadmap and DSA practice topic saving
ℹ tests 7
ℹ pass 7
```

---

## 🌐 Deployment

### Deploy to Render

The repository is pre-configured with `render.yaml` for instant deployment.

1. Create a free account on [Render](https://render.com).
2. Connect your GitHub account and select this repository.
3. Use the **Web Service** option:
   - **Environment**: `Node`
   - **Build Command**: `npm install`
   - **Start Command**: `npm start`
4. Set Environment Variables in the Render dashboard:
   - `NODE_ENV` = `production`
   - `GEMINI_API_KEY` = *your-key*
   - *(Optional)* `JUDGE0_API_KEY` = *your-rapidapi-key*
5. Click **Create Web Service**.

Detailed deployment instructions and troubleshooting can be found in [DEPLOYMENT_GUIDE.md](DEPLOYMENT_GUIDE.md).

---

## 🤝 Contributing

Contributions, bug reports, and feature requests are welcome!

1. Fork the project
2. Create your feature branch (`git checkout -b feature/AmazingFeature`)
3. Commit your changes (`git commit -m 'feat: Add some AmazingFeature'`)
4. Push to the branch (`git push origin feature/AmazingFeature`)
5. Open a Pull Request

---

## 📄 License

This project is licensed under the MIT License — see the [LICENSE](LICENSE) file for details.
