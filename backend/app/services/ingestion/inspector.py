import json
from pathlib import Path

import pandas as pd


def inspect_file(file_path: str):
    path = Path(file_path)

    if not path.exists():
        raise FileNotFoundError(
            f"File not found: {file_path}"
        )

    extension = path.suffix.lower()

    if extension == ".csv":

        try:
            dataframe = pd.read_csv(path)
        except (pd.errors.ParserError, pd.errors.EmptyDataError, UnicodeDecodeError, OSError) as error:
            raise ValueError(f"Unable to read CSV file: {error}") from error

        return [
            {
                "sheet_name": "csv",
                "rows": len(dataframe),
                "columns": [
                    str(column)
                    for column in dataframe.columns
                ],
                "sample": dataframe.head(20).fillna("").to_dict(
                    orient="records"
                )
            }
        ]

    if extension == ".xlsx":

        try:
            sheets = pd.read_excel(
                path,
                sheet_name=None,
                engine="openpyxl",
            )
        except Exception as error:
            raise ValueError(f"Unable to read Excel workbook: {error}") from error

        result = []

        for sheet_name, dataframe in sheets.items():

            result.append(
                {
                    "sheet_name": str(sheet_name),
                    "rows": len(dataframe),
                    "columns": [
                        str(column)
                        for column in dataframe.columns
                    ],
                    "sample": dataframe.head(20).fillna("").to_dict(
                        orient="records"
                    )
                }
            )

        return result

    if extension == ".json":
        try:
            data = json.loads(path.read_text(encoding="utf-8"))
        except (UnicodeDecodeError, json.JSONDecodeError, OSError) as error:
            raise ValueError(f"Unable to read JSON file: {error}") from error

        if not isinstance(data, dict) or set(data) != {"transactions"}:
            raise ValueError('JSON must be an object containing only a "transactions" array.')
        transactions = data["transactions"]
        if not isinstance(transactions, list) or not transactions:
            raise ValueError('"transactions" must be a non-empty array.')
        if any(not isinstance(transaction, dict) for transaction in transactions):
            raise ValueError("Each transaction must be a JSON object.")

        columns = list(dict.fromkeys(key for transaction in transactions for key in transaction))
        return [
            {
                "sheet_name": "transactions",
                "rows": len(transactions),
                "columns": columns,
                "sample": transactions[:20],
            }
        ]

    raise ValueError(
        f"Unsupported file type: {extension}"
    )