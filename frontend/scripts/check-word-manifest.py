import xml.etree.ElementTree as ET
from pathlib import Path
root=ET.parse("public/word/manifest.xml").getroot()
ns={"o":"http://schemas.microsoft.com/office/appforoffice/1.1"}
assert root.find("o:Permissions",ns).text=="ReadWriteDocument"
assert root.find("o:Hosts/o:Host",ns).attrib["Name"]=="Document"
assert root.find("o:DefaultSettings/o:SourceLocation",ns).attrib["DefaultValue"]=="https://agdlawai.com/word/taskpane.html"
for name in ["taskpane.html","taskpane.js","taskpane.css","authorize.html","authorize.js"]:
    assert Path("public/word",name).is_file()
print("Word pilot manifest structural checks passed (not Office host validation).")
