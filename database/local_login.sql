/* =====================================================================================
   LOCAL RUN ONLY: a SQL login for the DeliGo website on your own SQL Server.
   Run in SSMS AFTER the Milestone 2 script, seed_data.sql and Team_118.sql.

   1. Change the two values below: the name of the database you created, and a password
      of your choice (you will type the same password in server\.env).
   2. Execute the whole file.

   The login may only EXECUTE procedures/functions and SELECT; every change to the data
   goes through the Milestone 2 procedures.
   ===================================================================================== */
DECLARE @db       sysname       = N'LocalDeliveryMarketplace_Team_118';  -- your database name
DECLARE @password nvarchar(128) = N'Type-A-Password-Here';               -- your choice

IF DB_ID(@db) IS NULL
BEGIN
    RAISERROR(N'Database %s does not exist. Change @db to the name of your database.', 16, 1, @db);
    RETURN;
END

DECLARE @pw  nvarchar(300) = N'''' + REPLACE(@password, N'''', N'''''') + N'''';
DECLARE @sql nvarchar(max);

IF SUSER_ID(N'deligo_local') IS NULL
    SET @sql = N'CREATE LOGIN deligo_local WITH PASSWORD = ' + @pw + N', CHECK_POLICY = OFF, DEFAULT_DATABASE = ' + QUOTENAME(@db);
ELSE
    SET @sql = N'ALTER LOGIN deligo_local WITH PASSWORD = ' + @pw + N', CHECK_POLICY = OFF';
EXEC (@sql);

SET @sql = N'USE ' + QUOTENAME(@db) + N';
IF USER_ID(N''deligo_local'') IS NULL CREATE USER deligo_local FOR LOGIN deligo_local;
GRANT EXECUTE ON SCHEMA::dbo TO deligo_local;
GRANT SELECT  ON SCHEMA::dbo TO deligo_local;
DENY INSERT, UPDATE, DELETE, ALTER ON SCHEMA::dbo TO deligo_local;';
EXEC (@sql);

PRINT N'Login deligo_local is ready.';
