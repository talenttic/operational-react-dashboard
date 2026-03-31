# Enterprise Control Plane Template - Quick Start Guide

**Version**: 1.0  
**Last Updated**: 2026-03-30  
**Status**: Draft - Pending Testing

---

## Executive Summary

This guide provides step-by-step instructions for setting up the Enterprise Control Plane Template. The goal is to get a new user running in **< 10 minutes**.

**Target Audience**: Platform Admins (first-time setup)

---

## Prerequisites

### Required Software
- **Node.js**: v18.x or v20.x (LTS versions)
- **npm**: v9.x or v10.x
- **Git**: v2.x or higher

### Optional Software
- **Docker**: For PostgreSQL (if not using SQLite)
- **PostgreSQL**: v14.x or v15.x (for production)

### System Requirements
- **OS**: macOS, Linux, or Windows with WSL2
- **RAM**: 4GB minimum, 8GB recommended
- **Disk**: 2GB free space
- **Network**: Internet access for package installation

---

## Quick Start (5 Minutes)

### Step 1: Clone Repository (30 seconds)

```bash
git clone <repository-url>
cd refine-react-dashboard
```

### Step 2: Run Bootstrap Script (2 minutes)

```bash
npm run bootstrap
```

**What this does**:
- Installs all dependencies
- Creates `.env` file from template
- Sets up database (SQLite by default)
- Runs database migrations
- Seeds initial data (admin user, roles, permissions)

**Expected Output**:
```
✓ Dependencies installed
✓ Environment configured
✓ Database initialized
✓ Migrations applied
✓ Seed data created
✓ Bootstrap complete!
```

### Step 3: Start Application (30 seconds)

```bash
npm run dev:all
```

**What this starts**:
- API server on `http://localhost:3001`
- Web server on `http://localhost:5173`

### Step 4: Access Application (30 seconds)

1. Open browser to `http://localhost:5173`
2. Login with default credentials:
   - **Email**: `admin@example.com`
   - **Password**: `admin123` (change immediately!)

### Step 5: Change Default Password (1 minute)

1. Navigate to **Settings** → **Profile**
2. Click **Change Password**
3. Enter new password (min 8 characters, mixed case, numbers, symbols)
4. Click **Save**

**Total Time**: ~5 minutes

---

## Detailed Setup (10 Minutes)

### Step 1: Clone and Navigate

```bash
git clone <repository-url>
cd refine-react-dashboard
```

### Step 2: Environment Configuration

```bash
# Copy environment template
cp .env.example .env

# Edit environment variables
nano .env  # or use your preferred editor
```

**Key Environment Variables**:

```bash
# Database (SQLite for development)
DATABASE_URL=./data/app.sqlite

# Authentication
JWT_SECRET=your-secret-key-change-this
SESSION_SECRET=your-session-secret-change-this

# Server
PORT=3001
NODE_ENV=development

# CORS
CORS_ORIGIN=http://localhost:5173
```

### Step 3: Install Dependencies

```bash
npm install
```

### Step 4: Database Setup

```bash
# Run migrations
npm run db:migrate

# Seed initial data
npm run db:seed
```

### Step 5: Start Services

```bash
# Start both API and Web
npm run dev:all

# Or start individually:
npm run dev:api  # API server only
npm run dev:web  # Web server only
```

### Step 6: Verify Installation

1. **API Health Check**: `http://localhost:3001/health`
   - Should return: `{"status":"ok","timestamp":"..."}`

2. **Web Application**: `http://localhost:5173`
   - Should show login page

3. **Login Test**:
   - Email: `admin@example.com`
   - Password: `admin123`

---

## Configuration Options

### Database Options

#### SQLite (Default - Development)
```bash
DATABASE_URL=./data/app.sqlite
```

**Pros**: No setup required, file-based  
**Cons**: Not suitable for production

#### PostgreSQL (Production)
```bash
DATABASE_URL=postgresql://user:password@localhost:5432/dbname
```

**Setup**:
```bash
# Install PostgreSQL
# macOS
brew install postgresql
brew services start postgresql

# Ubuntu/Debian
sudo apt-get install postgresql postgresql-contrib
sudo systemctl start postgresql

# Create database
createdb refine_dashboard
```

### Authentication Options

#### Direct Auth (Default)
```bash
AUTH_PROVIDER=direct
```

#### OIDC
```bash
AUTH_PROVIDER=oidc
OIDC_ISSUER_URL=https://your-provider.com
OIDC_CLIENT_ID=your-client-id
OIDC_CLIENT_SECRET=your-client-secret
```

#### SAML
```bash
AUTH_PROVIDER=saml
SAML_ENTRY_POINT=https://your-provider.com/sso
SAML_ISSUER=your-issuer
SAML_CERT=your-certificate
```

---

## Troubleshooting

### Issue 1: Port Already in Use

**Error**: `EADDRINUSE: address already in use :::3001`

**Solution**:
```bash
# Find process using port
lsof -i :3001

# Kill process
kill -9 <PID>

# Or use different port
PORT=3002 npm run dev:api
```

### Issue 2: Database Connection Failed

**Error**: `SQLITE_CANTOPEN: unable to open database file`

**Solution**:
```bash
# Create data directory
mkdir -p data

# Run migrations
npm run db:migrate
```

### Issue 3: Permission Denied

**Error**: `EACCES: permission denied`

**Solution**:
```bash
# Fix npm permissions
sudo chown -R $(whoami) ~/.npm

# Or use npx
npx npm install
```

### Issue 4: Module Not Found

**Error**: `Cannot find module '...'`

**Solution**:
```bash
# Clear npm cache
npm cache clean --force

# Reinstall dependencies
rm -rf node_modules package-lock.json
npm install
```

### Issue 5: Login Failed

**Error**: `Invalid credentials`

**Solution**:
```bash
# Reset database
npm run db:reset

# Re-seed data
npm run db:seed
```

---

## Next Steps

### 1. Configure Branding
- Navigate to **Settings** → **Branding**
- Update app name, logo, colors
- See: `/docs/configuration.md`

### 2. Add Users
- Navigate to **Users** → **Add User**
- Create operator and developer accounts
- See: `/docs/auth.md`

### 3. Configure Roles
- Navigate to **Roles** → **Permissions**
- Review and customize role permissions
- See: `/docs/rbac-audit.md`

### 4. Install Plugins
- Navigate to **Plugins** → **Browse**
- Install required plugins
- See: `/docs/plugins.md`

### 5. Review Security
- Change all default passwords
- Review security settings
- See: `/docs/auth.md`

---

## Validation Checklist

After setup, verify:

- [ ] API server running on port 3001
- [ ] Web server running on port 5173
- [ ] Can access `http://localhost:5173`
- [ ] Can login with admin credentials
- [ ] Can change default password
- [ ] Can view dashboard
- [ ] Can access user management
- [ ] Can view audit logs
- [ ] No console errors in browser
- [ ] No errors in server logs

---

## Support

### Documentation
- **Architecture**: `/docs/tech-doc.md`
- **Configuration**: `/docs/configuration.md`
- **Authentication**: `/docs/auth.md`
- **RBAC**: `/docs/rbac-audit.md`
- **Plugins**: `/docs/plugins.md`

### Common Commands

```bash
# Development
npm run dev:all          # Start all services
npm run dev:api          # Start API only
npm run dev:web          # Start Web only

# Database
npm run db:migrate       # Run migrations
npm run db:seed          # Seed data
npm run db:reset         # Reset database

# Testing
npm run test             # Run all tests
npm run test:api         # Run API tests
npm run test:web         # Run Web tests

# Build
npm run build            # Build for production
npm run start            # Start production server
```

---

## Notes

- **Time Target**: < 10 minutes for first-time setup
- **Default Credentials**: Change immediately after first login
- **Database**: SQLite for development, PostgreSQL for production
- **Security**: Review security settings before production deployment
- **Support**: Check documentation before asking for help