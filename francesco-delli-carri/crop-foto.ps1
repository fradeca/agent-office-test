# Ritaglia la foto ritratto dallo screenshot del CV (pixel reali, nessuna IA)
# e la salva come assets\foto-francesco.jpg (JPEG qualita 90).
# Il sito usa automaticamente questo file se esiste; in sua assenza mostra
# lo stesso ritaglio applicato via CSS allo screenshot.
#
# Da PowerShell (dalla root del workspace):
#   powershell -NoProfile -ExecutionPolicy Bypass -File .\francesco-delli-carri\crop-foto.ps1
$ErrorActionPreference = 'Stop'
$src = 'C:\Users\dellicarrif\fradeca\agent-office-test\.agent-office\drops\fd27ee043454\bc0305e2-image.png'
$dst = 'C:\Users\dellicarrif\fradeca\agent-office-test\francesco-delli-carri\assets\foto-francesco.jpg'
Add-Type -AssemblyName System.Drawing
$img = [System.Drawing.Image]::FromFile($src)
$W = $img.Width; $H = $img.Height
# Box dentro i bordi della foto (foto circa x53-87%, y19-36% dello screenshot)
$x0 = [int][math]::Round($W * 0.545); $x1 = [int][math]::Round($W * 0.855)
$y0 = [int][math]::Round($H * 0.218); $y1 = [int][math]::Round($H * 0.358)
$srcRect = New-Object System.Drawing.Rectangle($x0, $y0, ($x1 - $x0), ($y1 - $y0))
$bmp = New-Object System.Drawing.Bitmap($srcRect.Width, $srcRect.Height)
$g = [System.Drawing.Graphics]::FromImage($bmp)
$g.DrawImage($img, (New-Object System.Drawing.Rectangle(0, 0, $srcRect.Width, $srcRect.Height)), $srcRect, [System.Drawing.GraphicsUnit]::Pixel)
$g.Dispose(); $img.Dispose()
New-Item -ItemType Directory -Force -Path (Split-Path $dst) | Out-Null
$codec = [System.Drawing.Imaging.ImageCodecInfo]::GetImageEncoders() | Where-Object MimeType -eq 'image/jpeg'
$params = New-Object System.Drawing.Imaging.EncoderParameters(1)
$params.Param[0] = New-Object System.Drawing.Imaging.EncoderParameter([System.Drawing.Imaging.Encoder]::Quality, [long]90)
$bmp.Save($dst, $codec, $params)
$bmp.Dispose()
Write-Output "SRC ${W}x${H} CROP x0=$x0 y0=$y0 x1=$x1 y1=$y1 OUT ${srcRect.Width}x${srcRect.Height} -> $dst"
