   require("dotenv").config();
   const app = require("./app");
   const { resumeMaintenanceTimer } = require("./lib/maintenance");

   const PORT = process.env.PORT || 5000;

   app.listen(PORT, () => {
     console.log(`Server running on http://localhost:${PORT}`);
     // A countdown that was running before a restart carries on (or, if its time
     // passed while the server was down, maintenance starts now).
     resumeMaintenanceTimer().catch((err) => console.error("Could not resume scheduled maintenance:", err));
   });