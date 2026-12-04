Add-Type -AssemblyName System.IO.Compression.FileSystem
$zip=[System.IO.Compression.ZipFile]::OpenRead((Join-Path $PWD 'Thuc_Don_Sushi_Nguyen_Lieu_Hinh_Anh.xlsx'))
function ReadEntry([string]$name){$e=$zip.GetEntry($name);if(-not $e){return $null};$r=[IO.StreamReader]::new($e.Open());try{$r.ReadToEnd()}finally{$r.Dispose()}}
try{
 $map=@();foreach($name in @('drawing1','drawing2')){[xml]$drawing=ReadEntry ('xl/drawings/'+$name+'.xml');[xml]$rels=ReadEntry ('xl/drawings/_rels/'+$name+'.xml.rels');if(-not $drawing){continue};foreach($anchor in $drawing.DocumentElement.ChildNodes){$from=$anchor.SelectSingleNode('./*[local-name()="from"]/*[local-name()="row"]');$blip=$anchor.SelectSingleNode('.//*[local-name()="blip"]');if(-not $blip){continue};$rid=$blip.GetAttribute('embed','http://schemas.openxmlformats.org/officeDocument/2006/relationships');$rel=$rels.SelectNodes('//*[local-name()="Relationship"]')|Where-Object {$_.Id -eq $rid};$image='xl/'+$rel.Target.Replace('../','');$map+=@{drawing=$name;row=if($from){[int]$from.InnerText+1}else{0};image=$image}}}
 New-Item -ItemType Directory -Force my-system/imports/sushi-menu/source-images|Out-Null
 foreach($m in $map){$entry=$zip.GetEntry($m.image);$dest=Join-Path $PWD ('my-system/imports/sushi-menu/source-images/'+[IO.Path]::GetFileName($m.image));[IO.Compression.ZipFileExtensions]::ExtractToFile($entry,$dest,$true)}
 $map|ConvertTo-Json -Depth 5|Set-Content my-system/imports/sushi-menu/image-map.json -Encoding utf8
 $map|Group-Object drawing|Select-Object Name,Count
 $map|Select-Object -First 4|ConvertTo-Json -Depth 4
}finally{$zip.Dispose()}
