#requires -Version 7.0
[CmdletBinding()]
param([switch]$SkipTests,[switch]$SkipDesktopExport,[string]$TestOutputDir)
& "$PSScriptRoot/tools/build.ps1" @PSBoundParameters
