#requires -Version 7.0
[CmdletBinding()]
param([switch]$SkipTests)
& "$PSScriptRoot/tools/build.ps1" @PSBoundParameters
