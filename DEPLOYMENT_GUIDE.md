# 🚀 Web-Inter-Prep Deployment Guide

## 🌐 Deploy to Render (Free Hosting)

Your Node.js/Express application is now ready for deployment to Render! Follow these steps:

### 📋 Prerequisites
- GitHub account (free)
- Render account (free)

### 🔧 Step 1: Push to GitHub

1. **Create a new repository on GitHub:**
   - Go to [github.com](https://github.com)
   - Click "New repository"
   - Name it: `web-inter-prep`
   - Make it public
   - Don't initialize with README (we already have one)

2. **Add GitHub as remote origin:**
   ```bash
   git remote add origin https://github.com/YOUR_USERNAME/web-inter-prep.git
   git branch -M main
   git push -u origin main
   ```

### 🚀 Step 2: Deploy to Render

1. **Go to Render:**
   - Visit [render.com](https://render.com)
   - Sign up/Login with your GitHub account

2. **Create New Web Service:**
   - Click "New +"
   - Select "Web Service"
   - Connect your GitHub repository
   - Select `web-inter-prep`

3. **Configure the Service:**
   - **Name:** `web-inter-prep`
   - **Environment:** `Node`
   - **Build Command:** `npm install`
   - **Start Command:** `npm start`
   - **Plan:** Free

4. **Environment Variables:**
   - `NODE_ENV`: `production`
   - `SECRET_KEY`: Generate a random string for security
   - `GEMINI_API_KEY`: Your Google Gemini API Key (for live AI generation)
   - `JUDGE0_API_KEY`: *(Optional)* RapidAPI key for Judge0 CE online compilation across 5 languages (leave blank for local native fallback)
   - `JUDGE0_API_HOST`: `judge0-ce.p.rapidapi.com`

5. **Click "Create Web Service"**

> **Note:** The DSA Coding Playground works automatically out-of-the-box! If `JUDGE0_API_KEY` is not provided, the backend falls back seamlessly to local native compilers (`node`, `python3`, `gcc`, `clang`, `javac`). For cloud environments like Render without preinstalled C++/Java compilers, setting `JUDGE0_API_KEY` from RapidAPI guarantees all 5 languages execute smoothly in isolated sandboxes.

> **Note:** Alternatively, you can deploy via Render Blueprint using the included `render.yaml`.

### ⏱️ Deployment Time
- **First deployment:** 5-10 minutes
- **Subsequent updates:** 2-5 minutes

### 🔄 Future Updates

After making changes locally, simply run:
```bash
./deploy.sh
```

This will:
- Add all changes
- Commit with timestamp
- Push to GitHub
- Trigger automatic deployment on Render

### 🌐 Your Public URL

Once deployed, your app will be available at:
```
https://web-inter-prep.onrender.com
```

### 📱 Features Available After Deployment

✅ **User Registration & Login**
✅ **NeetCode-style DSA Coding Arena & Online/Offline Compiler** (Python, C++, Java, C, JS)
✅ **Continuous Streak Counter** (Mock practice + DSA problem submissions)
✅ **AI Career Roadmap Integration with DSA Practice Path**
✅ **Dashboard with Comprehensive Statistics & Coding Progress**
✅ **Mock Interview System**
✅ **Resources Section**
✅ **Responsive Split-Pane Dark Mode Playground**
✅ **Database Persistence**

### 🛠️ Troubleshooting

**If deployment fails:**
1. Check Render logs for errors
2. Ensure all files are committed
3. Verify `package.json` dependencies and scripts
4. Check environment variables (`GEMINI_API_KEY`, etc.)

**Common issues:**
- Missing environment variables in Render settings
- Dependency installation timeout (Render handles standard `npm install`)
- Missing optional Judge0 credentials (system automatically falls back to local runner)

### 🔒 Security Notes

- Production secret key is automatically generated
- Database is isolated per deployment
- HTTPS is automatically enabled
- Session management is secure

### 📊 Monitoring

- Render provides built-in monitoring
- Check deployment status in dashboard
- View logs for debugging
- Monitor performance metrics

---

## 🎯 Quick Deploy Commands

```bash
# Initial setup
git remote add origin https://github.com/YOUR_USERNAME/web-inter-prep.git
git push -u origin main

# Future updates
./deploy.sh
```

Your interview preparation platform will be live and accessible to anyone worldwide! 🌍
