#requires -Version 7.0
# Reproduzierbarer Dokumentationsheader mit dem vorhandenen Radio-Emblem.
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing
$projectRoot = Split-Path -Parent $PSScriptRoot
$target = Join-Path $projectRoot 'assets/readme-header.png'
$bitmap = [Drawing.Bitmap]::new(1800,360)
$graphics = [Drawing.Graphics]::FromImage($bitmap)
$radio = [Drawing.Image]::FromFile((Join-Path $projectRoot 'src/assets/mischwerk-radio.png'))
$resources = [Collections.Generic.List[IDisposable]]::new()
function Brush([string]$hex) {
    $brush = [Drawing.SolidBrush]::new([Drawing.ColorTranslator]::FromHtml($hex))
    $resources.Add($brush)
    return $brush
}
function Font([single]$size, [Drawing.FontStyle]$style = [Drawing.FontStyle]::Regular) {
    $font = [Drawing.Font]::new('Bahnschrift',$size,$style,[Drawing.GraphicsUnit]::Pixel)
    $resources.Add($font)
    return $font
}
try {
    $graphics.SmoothingMode = 'AntiAlias'
    $graphics.InterpolationMode = 'HighQualityBicubic'
    $graphics.TextRenderingHint = 'AntiAliasGridFit'
    $background = [Drawing.Drawing2D.LinearGradientBrush]::new([Drawing.Rectangle]::new(0,0,1800,360),[Drawing.ColorTranslator]::FromHtml('#191d21'),[Drawing.ColorTranslator]::FromHtml('#303b41'),0)
    $resources.Add($background)
    $graphics.FillRectangle($background,0,0,1800,360)
    $accent = Brush '#d4a062'
    $white = Brush '#f3f4ef'
    $muted = Brush '#b9c4c7'
    $graphics.FillRectangle($accent,0,0,8,360)
    # Derselbe obere Emblem-Ausschnitt wie in der Studio-Kopfzeile.
    $crop = [single]($radio.Width * .74)
    $source = [Drawing.RectangleF]::new([single](($radio.Width-$crop)/2),0,$crop,$crop)
    $graphics.DrawImage($radio,[Drawing.RectangleF]::new(65,54,250,250),$source,[Drawing.GraphicsUnit]::Pixel)
    $graphics.DrawString('MISCHWERK',(Font 74 ([Drawing.FontStyle]::Bold)),$white,355,58)
    $graphics.DrawString('LIVE STUDIO',(Font 43 ([Drawing.FontStyle]::Bold)),$accent,360,147)
    $graphics.DrawString('Musik. Moderation. Liveübertragung.',(Font 24),$muted,362,224)
    $graphics.DrawString('WINDOWS  /  VERSION 1.1',(Font 18),$muted,362,292)
    $pen = [Drawing.Pen]::new([Drawing.ColorTranslator]::FromHtml('#d4a062'),5)
    $pen.StartCap = 'Round'; $pen.EndCap = 'Round'; $resources.Add($pen)
    $heights = @(28,50,84,42,118,158,76,104,56,132,90,46,70,32)
    for ($i=0;$i -lt $heights.Count;$i++) {
        $x = 1390 + $i*23
        $graphics.DrawLine($pen,$x,[single](180-$heights[$i]/2),$x,[single](180+$heights[$i]/2))
    }
    $bitmap.Save($target,[Drawing.Imaging.ImageFormat]::Png)
    Write-Host 'README-Header unter project/assets/readme-header.png erzeugt.'
} finally {
    $graphics.Dispose(); $bitmap.Dispose(); $radio.Dispose()
    foreach ($resource in $resources) { $resource.Dispose() }
}
