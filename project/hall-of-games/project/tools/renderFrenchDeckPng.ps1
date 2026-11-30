param([string]$OutputRoot = (Join-Path $PSScriptRoot '../src/client/assets/cards/french'))
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing
$deck = $OutputRoot
$assets = Join-Path $PSScriptRoot '../src/client/assets'
$size = @{ W = 1200; H = 1680 }
$ranks = @('A','2','3','4','5','6','7','8','9','10','J','Q','K')
$suits = @{ H = @{ Mark = [char]0x2665; Color = [Drawing.Color]::FromArgb(211,35,57) }; D = @{ Mark = [char]0x2666; Color = [Drawing.Color]::FromArgb(211,35,57) }; S = @{ Mark = [char]0x2660; Color = [Drawing.Color]::FromArgb(28,31,43) }; C = @{ Mark = [char]0x2663; Color = [Drawing.Color]::FromArgb(28,31,43) } }
$pips = @{ '2' = @(@(600,520),@(600,1160)); '3' = @(@(600,430),@(600,840),@(600,1250)); '4' = @(@(370,490),@(830,490),@(370,1190),@(830,1190)); '5' = @(@(370,490),@(830,490),@(600,840),@(370,1190),@(830,1190)); '6' = @(@(370,420),@(830,420),@(370,840),@(830,840),@(370,1260),@(830,1260)); '7' = @(@(370,400),@(830,400),@(600,610),@(370,900),@(830,900),@(370,1280),@(830,1280)); '8' = @(@(370,350),@(830,350),@(600,560),@(370,760),@(830,760),@(370,970),@(830,970),@(600,1280)); '9' = @(@(370,330),@(830,330),@(370,560),@(830,560),@(600,840),@(370,1120),@(830,1120),@(370,1350),@(830,1350)); '10' = @(@(370,300),@(830,300),@(600,460),@(370,650),@(830,650),@(370,1030),@(830,1030),@(600,1220),@(370,1380),@(830,1380)) }

function RoundedPath([int]$x,[int]$y,[int]$w,[int]$h,[int]$radius) {
  $path = New-Object System.Drawing.Drawing2D.GraphicsPath
  $d = $radius * 2
  $path.AddArc($x,$y,$d,$d,180,90); $path.AddArc($x+$w-$d,$y,$d,$d,270,90)
  $path.AddArc($x+$w-$d,$y+$h-$d,$d,$d,0,90); $path.AddArc($x,$y+$h-$d,$d,$d,90,90); $path.CloseFigure()
  return $path
}
function DrawText($g,$text,$font,$brush,$x,$y,$format) { $g.DrawString($text,$font,$brush,(New-Object Drawing.RectangleF(($x - 114),$y,228,170)),$format) }
function DrawCorner($g,$rank,$suit,$turn) {
  $state = $g.Save()
  if ($turn) { $g.TranslateTransform($size.W,$size.H); $g.RotateTransform(180) }
  $align = New-Object Drawing.StringFormat; $align.Alignment = [Drawing.StringAlignment]::Center
  $rankFont = New-Object Drawing.Font('Arial',180,[Drawing.FontStyle]::Bold,[Drawing.GraphicsUnit]::Pixel)
  $suitFont = New-Object Drawing.Font('Segoe UI Symbol',150,[Drawing.FontStyle]::Regular,[Drawing.GraphicsUnit]::Pixel)
  $brush = New-Object Drawing.SolidBrush($suit.Color)
  DrawText $g $rank $rankFont $brush 114 74 $align; DrawText $g $suit.Mark $suitFont $brush 114 230 $align
  $rankFont.Dispose(); $suitFont.Dispose(); $brush.Dispose(); $align.Dispose(); $g.Restore($state)
}
function DrawPip($g,$mark,$color,$point,$turned) {
  $state = $g.Save()
  if ($turned) { $g.TranslateTransform($point[0]*2,$point[1]*2); $g.RotateTransform(180) }
  $font = New-Object Drawing.Font('Segoe UI Symbol',196,[Drawing.FontStyle]::Regular,[Drawing.GraphicsUnit]::Pixel)
  $brush = New-Object Drawing.SolidBrush($color); $align = New-Object Drawing.StringFormat; $align.Alignment = [Drawing.StringAlignment]::Center; $align.LineAlignment = [Drawing.StringAlignment]::Center
  $g.DrawString($mark,$font,$brush,(New-Object Drawing.RectangleF(($point[0] - 130),($point[1] - 140),260,280)),$align)
  $font.Dispose(); $brush.Dispose(); $align.Dispose(); $g.Restore($state)
}
function DrawRose($g,$black) {
  $rose = [Drawing.Image]::FromFile((Join-Path $PSScriptRoot '../src/client/games/knuddelmory/assets/cards/knuddels-roses.png'))
  $state = $g.Save(); $g.TranslateTransform(600,850); $g.RotateTransform(90)
  if ($black) { $attributes = New-Object Drawing.Imaging.ImageAttributes; $matrix = New-Object Drawing.Imaging.ColorMatrix; $matrix.Matrix00 = .3; $matrix.Matrix01 = .3; $matrix.Matrix02 = .3; $matrix.Matrix10 = .3; $matrix.Matrix11 = .3; $matrix.Matrix12 = .3; $matrix.Matrix20 = .3; $matrix.Matrix21 = .3; $matrix.Matrix22 = .3; $matrix.Matrix33 = 1; $matrix.Matrix44 = 1; $attributes.SetColorMatrix($matrix); $g.DrawImage($rose,(New-Object Drawing.Rectangle(-1010,-325,2020,650)),0,0,$rose.Width,$rose.Height,[Drawing.GraphicsUnit]::Pixel,$attributes); $attributes.Dispose() } else { $g.DrawImage($rose,(New-Object Drawing.Rectangle(-1010,-325,2020,650))) }
  $g.Restore($state); $rose.Dispose()
}
function RenderCard($rank,$code) {
  $suit = $suits[$code]; $bitmap = New-Object Drawing.Bitmap($size.W,$size.H,[Drawing.Imaging.PixelFormat]::Format32bppArgb); $g = [Drawing.Graphics]::FromImage($bitmap)
  $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias; $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic; $g.TextRenderingHint = [System.Drawing.Text.TextRenderingHint]::AntiAliasGridFit; $g.Clear([Drawing.Color]::Transparent)
  $card = RoundedPath 10 10 1180 1660 68; $g.FillPath((New-Object Drawing.SolidBrush([Drawing.Color]::FromArgb(255,253,247))),$card); $g.DrawPath((New-Object Drawing.Pen([Drawing.Color]::FromArgb(44,48,61),10)),$card); $card.Dispose()
  $inner = RoundedPath 28 28 1144 1624 48; $g.DrawPath((New-Object Drawing.Pen([Drawing.Color]::FromArgb(185,$suit.Color),4)),$inner); $inner.Dispose(); DrawCorner $g $rank $suit $false; DrawCorner $g $rank $suit $true
  if ($rank -eq 'A') { $watermark = New-Object Drawing.Font('Segoe UI Symbol',780,[Drawing.FontStyle]::Regular,[Drawing.GraphicsUnit]::Pixel); $ghost = New-Object Drawing.SolidBrush([Drawing.Color]::FromArgb(42,$suit.Color)); $format = New-Object Drawing.StringFormat; $format.Alignment = [Drawing.StringAlignment]::Center; $format.LineAlignment = [Drawing.StringAlignment]::Center; $g.DrawString($suit.Mark,$watermark,$ghost,(New-Object Drawing.RectangleF(190,390,820,900)),$format); $watermark.Dispose(); $ghost.Dispose(); $format.Dispose(); DrawRose $g ($code -in @('C','S')) }
  elseif ($rank -in @('J','Q','K')) { $panel = RoundedPath 245 330 710 1020 66; $g.FillPath((New-Object Drawing.SolidBrush([Drawing.Color]::FromArgb(20,$suit.Color))),$panel); $g.DrawPath((New-Object Drawing.Pen($suit.Color,10)),$panel); $panel.Dispose(); $colour = @{ J='knuddel-green.png'; Q='knuddel-pink.png'; K='knuddel-blue.png' }[$rank]; $figure = [Drawing.Image]::FromFile((Join-Path $assets "figures/full/$colour")); $g.DrawImage($figure,(New-Object Drawing.Rectangle(255,450,690,660))); $figure.Dispose() }
  else { $markFont = New-Object Drawing.Font('Segoe UI Symbol',820,[Drawing.FontStyle]::Regular,[Drawing.GraphicsUnit]::Pixel); $ghost = New-Object Drawing.SolidBrush([Drawing.Color]::FromArgb(18,$suit.Color)); $format = New-Object Drawing.StringFormat; $format.Alignment = [Drawing.StringAlignment]::Center; $format.LineAlignment = [Drawing.StringAlignment]::Center; $g.DrawString($suit.Mark,$markFont,$ghost,(New-Object Drawing.RectangleF(170,390,860,900)),$format); $markFont.Dispose(); $ghost.Dispose(); $format.Dispose(); $turnAt = [Math]::Ceiling($pips[$rank].Count / 2); for ($i=0; $i -lt $pips[$rank].Count; $i++) { DrawPip $g $suit.Mark $suit.Color $pips[$rank][$i] ($i -ge $turnAt) } }
  $target = Join-Path $deck "$code-$rank.png"; $bitmap.Save($target,[Drawing.Imaging.ImageFormat]::Png); $g.Dispose(); $bitmap.Dispose()
}
function RenderJoker($name,$red,$figureFile) {
  $color = if ($red) { [Drawing.Color]::FromArgb(211,35,57) } else { [Drawing.Color]::FromArgb(28,31,43) }; $bitmap = New-Object Drawing.Bitmap($size.W,$size.H,[Drawing.Imaging.PixelFormat]::Format32bppArgb); $g = [Drawing.Graphics]::FromImage($bitmap)
  $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias; $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic; $g.TextRenderingHint = [System.Drawing.Text.TextRenderingHint]::AntiAliasGridFit; $g.Clear([Drawing.Color]::Transparent)
  $card = RoundedPath 10 10 1180 1660 68; $g.FillPath((New-Object Drawing.SolidBrush([Drawing.Color]::FromArgb(255,253,247))),$card); $g.DrawPath((New-Object Drawing.Pen([Drawing.Color]::FromArgb(44,48,61),10)),$card); $card.Dispose()
  $font = New-Object Drawing.Font('Arial',92,[Drawing.FontStyle]::Bold,[Drawing.GraphicsUnit]::Pixel); $brush = New-Object Drawing.SolidBrush($color); $format = New-Object Drawing.StringFormat; $format.Alignment = [Drawing.StringAlignment]::Center; $g.DrawString('JOKER',$font,$brush,(New-Object Drawing.RectangleF(120,130,960,150)),$format); $font.Dispose(); $font = New-Object Drawing.Font('Arial',58,[Drawing.FontStyle]::Bold,[Drawing.GraphicsUnit]::Pixel); $g.DrawString('HALL OF GAMES',$font,$brush,(New-Object Drawing.RectangleF(120,1410,960,100)),$format); $font.Dispose(); $brush.Dispose(); $format.Dispose()
  $panel = RoundedPath 220 350 760 920 66; $g.FillPath((New-Object Drawing.SolidBrush([Drawing.Color]::FromArgb(20,$color))),$panel); $g.DrawPath((New-Object Drawing.Pen($color,10)),$panel); $panel.Dispose(); $figure = [Drawing.Image]::FromFile((Join-Path $assets "figures/full/$figureFile")); $g.DrawImage($figure,(New-Object Drawing.Rectangle(260,530,680,600))); $figure.Dispose()
  $bitmap.Save((Join-Path $deck "$name.png"),[Drawing.Imaging.ImageFormat]::Png); $g.Dispose(); $bitmap.Dispose()
}
foreach ($code in 'H','D','S','C') { foreach ($rank in $ranks) { RenderCard $rank $code } }
RenderJoker 'JOKER-R1' $true 'knuddel-red.png'; RenderJoker 'JOKER-R2' $true 'knuddel-pink.png'; RenderJoker 'JOKER-B1' $false 'knuddel-purple.png'; RenderJoker 'JOKER-B2' $false 'knuddel-turquoise.png'
Write-Output '56 hochaufgelöste französische PNG-Karten erzeugt.'
