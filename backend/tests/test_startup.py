import app.main as main_module


def test_create_indexes_accepts_equivalent_email_index_with_legacy_name(test_database):
    test_database["users"].create_index(
        [("email", 1)],
        unique=True,
        name="users_email_unique",
    )

    main_module._create_indexes()

    indexes = list(test_database["users"].list_indexes())
    email_indexes = [index for index in indexes if list(index["key"].items()) == [("email", 1)]]
    assert len(email_indexes) == 1
    assert email_indexes[0]["name"] == "users_email_unique"
    assert email_indexes[0]["unique"] is True
