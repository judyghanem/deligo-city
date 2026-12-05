@echo off
REM DEVELOPMENT ONLY: empties and re-seeds the local DeliGo_Dev database (LocalDB).
set L=(localdb)\MSSQLLocalDB
sqlcmd -S "%L%" -d DeliGo_Dev -b -Q "EXEC dropAllTables; EXEC createAllTables;" || exit /b 1
sqlcmd -S "%L%" -d DeliGo_Dev -b -i "%~dp0..\..\database\02_seed_azure.sql" || exit /b 1
echo DeliGo_Dev reset to the seed data.
