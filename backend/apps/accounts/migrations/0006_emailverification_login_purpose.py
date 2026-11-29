from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [("accounts", "0005_alter_user_role")]

    operations = [
        migrations.AlterField(
            model_name="emailverification",
            name="purpose",
            field=models.CharField(
                max_length=10,
                choices=[("signup", "Signup"), ("verify", "Existing account"), ("login", "Customer login")],
            ),
        ),
    ]
