from django.core.management.color import no_style
from django.db import migrations


def import_payroll(apps, schema_editor):
    connection = schema_editor.connection
    quote = connection.ops.quote_name
    imported = []
    with connection.cursor() as cursor:
        for source_name, target_name in (
            ("Employee", "PayrollEmployee"),
            ("SalarySheet", "PayrollSheet"),
            ("SalaryEntry", "PayrollEntry"),
        ):
            source = apps.get_model("employees", source_name)
            target = apps.get_model("main_admin", target_name)
            columns = ", ".join(quote(field.column) for field in source._meta.local_fields)
            cursor.execute(
                f"INSERT INTO {quote(target._meta.db_table)} ({columns}) "
                f"SELECT {columns} FROM {quote(source._meta.db_table)}"
            )
            imported.append(target)
        for statement in connection.ops.sequence_reset_sql(no_style(), imported):
            cursor.execute(statement)


class Migration(migrations.Migration):
    dependencies = [
        ("employees", "0003_salarysheet_and_salary_snapshots"),
        ("main_admin", "0003_payrollsheet_payrollemployee_payrollentry"),
    ]
    operations = [migrations.RunPython(import_payroll)]
