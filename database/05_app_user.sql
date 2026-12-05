/* =====================================================================================
   Least-privilege database user for the DeliGo API (run once, on the DeliGo database).
   The API signs in as this user, never as the server admin.
   It may only EXECUTE procedures/scalar functions and SELECT from views/functions;
   all inserts, updates and deletes happen inside the Milestone 2 procedures.

   Run with sqlcmd so the password is asked for and never written in this file:
     sqlcmd -S <server>.database.windows.net -d DeliGo -U <admin> -i 05_app_user.sql -v APP_PASSWORD="..."
   ===================================================================================== */
IF NOT EXISTS (SELECT 1 FROM sys.database_principals WHERE name = 'deligo_app')
    CREATE USER deligo_app WITH PASSWORD = '$(APP_PASSWORD)';
ELSE
    ALTER USER deligo_app WITH PASSWORD = '$(APP_PASSWORD)';
GO
GRANT EXECUTE ON SCHEMA::dbo TO deligo_app;
GRANT SELECT  ON SCHEMA::dbo TO deligo_app;
DENY INSERT, UPDATE, DELETE, ALTER ON SCHEMA::dbo TO deligo_app;
GO
PRINT 'deligo_app is ready.';
GO
