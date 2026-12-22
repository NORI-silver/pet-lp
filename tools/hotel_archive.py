"""ホテルを再取り込みするときの非掲載ID。記録は hotels.json に残す。"""


def archived_ids(data, category):
    if category != "hotels":
        return set()
    return {entry["id"] for entry in data.get("unpublished_hotels", [])}
