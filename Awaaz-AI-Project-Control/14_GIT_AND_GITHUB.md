# 🐙 Awaaz-AI — Git, GitHub & Version Control Guide

> **Team**: NEXORA (SIH 2026)  
> **Repository Rules**: Never commit secrets. Always verify build before pushing.  

---

## 🚫 Critical Git Rule: Never Commit Secrets
The `.gitignore` files in `awaaz-backend` and `awaaz-frontend` protect you against committing:
* `.env` and `.env.local` (Contains database passwords, `JWT_SECRET`, and `GEMINI_API_KEY`)
* `node_modules/` (Heavy third-party package dependencies)
* `.next/` (Next.js build artifacts)
* `uploads/` (Uploaded citizen photos and local evidence)

---

## 📚 Beginner's Guide: Core Git Commands

```text
[Working Directory] ──(git add)──> [Staging Area] ──(git commit)──> [Local Git Repo] ──(git push)──> [GitHub Remote]
```

### 1. `git status`
* **What It Does**: Shows which files were edited, added, or deleted since your last commit.
* **When to Run**: Run this first before touching anything else!
* **Command**:
  ```bash
  git status
  ```

### 2. `git add`
* **What It Does**: Moves your modified files to the **Staging Area** (prepares them to be saved).
* **Commands**:
  ```bash
  # Stage a specific file:
  git add Awaaz-AI-Project-Control/00_START_HERE.md

  # Stage all documentation changes safely:
  git add Awaaz-AI-Project-Control/
  ```

### 3. `git commit -m "Your descriptive message"`
* **What It Does**: Creates a permanent snapshot of staged changes in your **local** history.
* **Example**:
  ```bash
  git commit -m "docs: add central control folder and project references for SIH 2026"
  ```

### 4. `git pull origin main`
* **What It Does**: Fetches and merges the latest changes from GitHub onto your local machine.
* **When to Run**: Always run this before starting new work if teammates are also contributing.

### 5. `git push origin main`
* **What It Does**: Uploads your local commits to the remote GitHub repository so teammates and evaluators can view them.

---

## 🛡️ Pre-Commit Safety Checklist

Before running `git commit` and `git push`:
1. [ ] Run `git status` to verify no `.env` or `.env.local` files are in "Changes to be committed".
2. [ ] In `awaaz-frontend`, run `npm run build` to ensure the project compiles with 0 errors.
3. [ ] In `awaaz-backend`, ensure all automated test suites pass.
4. [ ] Verify that no API keys or passwords have been hardcoded into `.js` or `.tsx` files.
