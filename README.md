# CampusCare – Campus Waste and Damage Management System

**CampusCare** is a modern, full-stack campus operations web application for logging, reviewing, prioritizing, dispatching, and tracking maintenance complaints (waste disposal, broken classroom furniture, electrical hazards, plumbing leaks, and campus infrastructure).

---

## 1. System Architecture & Tech Stack

| Layer | Technology | Purpose |
|---|---|---|
| **Frontend** | React 19, Vite 8, React Router 7 | Modern reactive single-page application dashboard |
| **Styling** | CSS3 (Modern SaaS design system) | Responsive, high-contrast, clean indigo/white theme |
| **Visualization** | Chart.js 4, react-chartjs-2 | 6 real-time operational analytics and report charts |
| **Icons** | Lucide React | Professional vector interface icons |
| **Backend API** | Python 3.12, Flask 3, Flask-CORS | REST API endpoints, JWT authentication & role authorization |
| **Database ORM** | Flask-SQLAlchemy 3, PyMySQL | Relational data models, parameterized queries, and transactions |
| **Security** | Bcrypt password hashing | Secure salted password storage for all users |
| **Database** | MySQL Community Server 8.0+ / 9.0+ / 26.0+ | Persistent relational storage (`campus_db`) |
| **Resilience** | SQLite automatic dev fallback | Seamless evaluation even if local MySQL is offline |

---

## 2. Default Demo Accounts (Password: `Campus@123`)

| Role | Email | Capabilities |
|---|---|---|
| **Administrator** | `admin@campuscare.edu` | View all complaints, approve/reject, set priority, assign technicians, inspect analytics & staff workload |
| **Maintenance Staff** | `arun@campuscare.edu` | View assigned work orders, update task progress, record spare parts repaired/replaced and costs |
| **Campus Student** | `student@campuscare.edu` | Report campus issues, upload photos, track status history, receive notifications |

> **College Presentation Note:** You can also switch roles with 1 click directly from the left sidebar or the Settings page without re-logging in!

---

## 3. Local Software Requirements

- **Operating System:** Windows 11 (or Windows 10)
- **Node.js:** v18 or newer (v20+ recommended)
- **Python:** v3.10 or newer (v3.12 verified)
- **MySQL Community Server:** v8.0 or newer (optional for live MySQL mode; SQLite fallback works out-of-the-box)
- **Terminal:** Windows PowerShell

---

## 4. Setup and Running Instructions (Windows PowerShell)

### Step 1: Open the Project in VS Code / PowerShell
Open PowerShell in the project directory:
```powershell
cd c:\Users\Pranjali\Desktop\CampusManagement
```

---

### Step 2: Set Up Backend (Python & Flask)

1. **Activate the pre-configured virtual environment** (or create one):
   ```powershell
   # If backend\venv does not exist:
   python -m venv backend\venv

   # Activate virtual environment:
   .\backend\venv\Scripts\Activate.ps1
   ```
   *(If PowerShell gives an ExecutionPolicy restriction, run `Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass` or directly invoke `backend\venv\Scripts\python.exe`)*

2. **Install backend dependencies**:
   ```powershell
   backend\venv\Scripts\pip.exe install -r backend\requirements.txt
   ```

3. **Configure Environment Variables**:
   Inspect or customize `backend/.env`:
   ```ini
   FLASK_ENV=development
   FLASK_DEBUG=1
   SECRET_KEY=campuscare_super_secret_jwt_key_2026

   # MySQL settings (set your local root password):
   DB_USER=root
   DB_PASSWORD=your_mysql_password
   DB_HOST=127.0.0.1
   DB_PORT=3306
   DB_NAME=campus_db

   # Set to True to allow seamless fallback if MySQL server is offline:
   USE_SQLITE_FALLBACK=True
   ```

4. **Run Automated Backend Tests**:
   ```powershell
   backend\venv\Scripts\python.exe -m unittest backend/tests/test_api.py
   ```
   *Expected output: `Ran 13 tests ... OK`*

5. **Start Flask API Server**:
   ```powershell
   backend\venv\Scripts\python.exe backend\app.py
   ```
   *The Flask API starts on: **http://127.0.0.1:5000***  
   *Verify health endpoint: **http://127.0.0.1:5000/api/health***

---

### Step 3: Set Up MySQL Database (Optional for MySQL Mode)

If you have MySQL Community Server or MySQL Workbench running:
1. Open **MySQL Workbench** or run `mysql -u root -p`.
2. Execute `database/schema.sql` to generate database tables and relationships:
   ```sql
   SOURCE database/schema.sql;
   ```
3. If updating an existing MySQL database, execute the manual address migration:
   ```sql
   SOURCE database/migrate_add_manual_address.sql;
   ```
4. Execute `database/sample_data.sql` to seed realistic initial data:
   ```sql
   SOURCE database/sample_data.sql;
   ```
5. (Optional) Run `database/create_user.sql` to configure a least-privilege dedicated user `campus_user`.

---

### Step 4: Set Up and Start Frontend (React + Vite)

Open a **second PowerShell window** at the project root:
```powershell
cd c:\Users\Pranjali\Desktop\CampusManagement
```

1. **Build and verify frontend compilation**:
   ```powershell
   npm.cmd run build
   ```
   *(or `cd frontend && npm.cmd run build`)*

2. **Start the Vite development server**:
   ```powershell
   npm.cmd run dev
   ```
   *(or `cd frontend && npm.cmd run dev`)*

3. **Open the Application**:
   Navigate your browser to:
   **http://localhost:5173**

---

## 5. Demonstration Walkthrough (Viva / Evaluation Guide)

### Flow 1: Student Logs a Campus Complaint (Standard Location)
1. Select the **Student** role in the sidebar or login with `student@campuscare.edu`.
2. Click **Report a Problem** in the sidebar.
3. Fill in:
   - **Title**: `Exposed live electric wire sparking near library entrance`
   - **Category**: `Electrical`
   - **Campus Location**: Select `Central Library Block` from the searchable dropdown
   - **Description**: `Copper wiring is sticking out of switchboard and sparked when touched.`
4. Observe the **Smart Priority Guidance** card automatically recommend **Critical** with explainable rationale based on safety-critical hazard detection.
5. Click **Submit Grievance**.
6. Switch to **Complaints** tab to see your new complaint registered with ID (e.g. `CW005`) and priority badge.

### Flow 1B: Student Logs a Complaint with Precise Manual Address
1. In the **Report a Problem** form, click the **`+ Enter Address Manually`** button.
2. Notice the dedicated manual address card expands with precision fields:
   - **Building / Block**: `ECE Block` *(Required)*
   - **Floor**: `3rd Floor` *(Required)*
   - **Room Number**: `Lab 304` *(Optional)*
   - **Specific Area / Landmark**: `Opposite Signal Processing Lab` *(Required)*
   - **Full Address / Directions**: `Enter via South staircase and turn right` *(Optional)*
3. Fill in Title and Description, then click **Submit Grievance**.
4. In the **Complaints** register, observe the formatted location label:
   `Manual Address — ECE Block, Floor: 3rd Floor, Room: Lab 304 (Near Opposite Signal Processing Lab)` accompanied by a distinctive **[MANUAL]** badge.
5. Click **View** to open the complaint dossier and verify the structured address breakdown card.

### Flow 2: Administrator Reviews, Sets Priority, and Assigns Staff
1. Switch to the **Administrator** role (`admin@campuscare.edu`).
2. Open **Complaints** register.
3. Click **View** on the newly submitted complaint.
4. Review the details, enter administrative remarks (e.g., `Approved for emergency dispatch`), and click **Approve Complaint**.
5. In the **Assign to Qualified Maintenance Staff** dropdown, observe staff members ranked by trade skill and current workload. Select electrician **Arun Kumar** and click **Assign Task**.
6. The complaint status transitions to **Assigned**, and a work order is generated.

### Flow 3: Maintenance Staff Records Repairs & Replacements
1. Switch to the **Maintenance Staff** role (`arun@campuscare.edu`).
2. Open the **Maintenance Tasks** tab.
3. Locate the assigned work order and click **Add Item / Spare**.
4. Record parts used:
   - **Item Name**: `Modular 16A safety switchboard`
   - **Quantity**: `1`
   - **Action Taken**: `Replaced`
   - **Estimated Cost**: `180`
   - **Actual Cost**: `175`
5. Click **Save Item Record**.
6. Update task progress to **In Progress**, then click **Mark Resolved**.
7. Confirm that the parent complaint status automatically updates to **Resolved** with resolution timestamp.

### Flow 4: Inspect Granular Asset Tracking & Executive Analytics
1. Open **Repair & Replacement** tab:
   - Observe that item counts (repaired vs replaced vs disposed) and financial expenditures are computed strictly from item records, not complaint ticket counts.
2. Open **Analysis & Reports** tab:
   - Chart 1: Monthly Complaints Reported vs Resolved
   - Chart 2: Issues by Category (Doughnut)
   - Chart 3: Issues by Priority Level
   - Chart 4: Physical Items Repaired vs Replaced vs Disposed
   - Chart 5: Technician Workload Distribution
   - Metric 6: Average Complaint Turnaround Time (hours)

---

## 6. Troubleshooting Common Issues

### A. Blank White Page on Frontend
- **Cause:** Occurs if `package.json` dependencies are split or multiple instances of React are loaded.
- **Solution:** Handled! The project now has an `ErrorBoundary.jsx` and deduplication configured in `vite.config.js`. If you see an error screen, click **Reload Page**. Always use `npm.cmd` on Windows.

### B. Port Conflicts (Port 5173 or 5000 in use)
- **Frontend Port 5173 in use:**
  Vite will automatically offer port `5174` or you can run:
  ```powershell
  npm.cmd --prefix frontend run dev -- --port 5175
  ```
- **Backend Port 5000 in use:**
  Set `$env:PORT=5001; backend\venv\Scripts\python.exe backend\app.py` in PowerShell.

### C. MySQL Server Connection Refused
- If your MySQL Server service is stopped, CampusCare seamlessly activates the **SQLite fallback database** (`backend/campus_db.sqlite`) so you can demo without interruptions.
- To connect to live MySQL, start MySQL service via Windows Services (`services.msc` -> `MySQL80` / `MySQL26` -> Start) and update `DB_PASSWORD` in `backend/.env`.

---

## 7. Project Cost Estimate

| Component | License / Platform | Estimated Cost |
|---|---|---|
| **Visual Studio Code** | Open Source / Free | ₹0 |
| **React & Vite** | MIT License | ₹0 |
| **Python & Flask** | BSD License | ₹0 |
| **MySQL Community Edition** | GPL License | ₹0 |
| **Chart.js & Lucide Icons** | MIT License | ₹0 |
| **Local College Development Total** | Self-hosted Localhost | **₹0 (Completely Free)** |

*Optional production hosting (AWS EC2, Render, Cloud SQL, custom `.edu` domain) typically ranges from ₹400 – ₹1,200/month if deployed to cloud infrastructure.*

