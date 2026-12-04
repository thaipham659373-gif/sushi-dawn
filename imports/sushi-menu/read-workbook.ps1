Add-Type -AssemblyName System.IO.Compression.FileSystem
$base = (Get-Location).Path
$zip = [System.IO.Compression.ZipFile]::OpenRead((Join-Path $base 'Thuc_Don_Sushi_Nguyen_Lieu_Hinh_Anh.xlsx'))
function ReadEntry([string]$name) { $e=$zip.GetEntry($name); if($null -eq $e){return $null};$r=[System.IO.StreamReader]::new($e.Open());try{return $r.ReadToEnd()}finally{$r.Dispose()} }
try {
 [xml]$shared=ReadEntry 'xl/sharedStrings.xml'
 $strings=@();if($shared){$strings=@($shared.SelectNodes('//*[local-name()="si"]') | ForEach-Object {($_.SelectNodes('.//*[local-name()="t"]') | ForEach-Object {$_.InnerText}) -join ''})}
 [xml]$book=ReadEntry 'xl/workbook.xml';[xml]$rels=ReadEntry 'xl/_rels/workbook.xml.rels'
 $sheets=@();foreach($sheet in $book.SelectNodes('//*[local-name()="sheet"]')){
 $rid=$sheet.GetAttribute('id','http://schemas.openxmlformats.org/officeDocument/2006/relationships');$rel=$rels.SelectNodes('//*[local-name()="Relationship"]')|Where-Object {$_.Id -eq $rid};$target=$rel.Target.TrimStart('/');if(-not $target.StartsWith('xl/')){$target='xl/'+$target}
 [xml]$xml=ReadEntry $target
 $rows=@();foreach($row in $xml.SelectNodes('//*[local-name()="sheetData"]/*[local-name()="row"]')){$cells=[ordered]@{};foreach($cell in $row.SelectNodes('./*[local-name()="c"]')){$col=$cell.r -replace '\d','';$value=$cell.SelectSingleNode('./*[local-name()="v"]');$val=if($value){$value.InnerText}else{''};if($cell.t -eq 's'){$val=$strings[[int]$val]}elseif($cell.t -eq 'inlineStr'){$val=($cell.SelectNodes('.//*[local-name()="t"]')|ForEach-Object {$_.InnerText}) -join ''};$cells[$col]=$val};$rows+=@{row=[int]$row.r;cells=$cells}}
 $sheets+=@{name=$sheet.name;path=$target;rows=$rows;hyperlinks=@($xml.SelectNodes('//*[local-name()="hyperlink"]')|ForEach-Object {$_.OuterXml})}
 }
 $result=@{sheets=$sheets;zipEntries=@($zip.Entries|ForEach-Object {$_.FullName})}
 $result|ConvertTo-Json -Depth 15|Set-Content -LiteralPath my-system/imports/sushi-menu/workbook-extracted.json -Encoding utf8
 $sheets|ForEach-Object {Write-Output ('SHEET '+$_.name+' ROWS '+$_.rows.Count);$_.rows|Select-Object -First 9|ConvertTo-Json -Depth 6}
}finally{$zip.Dispose()}
