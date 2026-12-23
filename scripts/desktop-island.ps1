# Mavity - Desktop Dynamic Island (Windows Native Frameless WPF)
# Copyright (c) 2026 kaifeng (Skye-K). All Rights Reserved.
# Licensed under Mavity Personal Non-Commercial License. See LICENSE file.

param(
  [int]$BridgePort = 37821
)

$ErrorActionPreference = 'SilentlyContinue'

# Single instance guard
$createdNew = $false
$mutex = New-Object System.Threading.Mutex($true, 'Local\MavityDesktopIslandMutex', [ref]$createdNew)
if (-not $createdNew) {
  exit 0
}

Add-Type -AssemblyName PresentationFramework
Add-Type -AssemblyName PresentationCore
Add-Type -AssemblyName WindowsBase

Add-Type -TypeDefinition @"
using System;
using System.Runtime.InteropServices;

public static class MavityWin32 {
  [DllImport("user32.dll")]
  public static extern IntPtr GetForegroundWindow();

  [DllImport("user32.dll")]
  public static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint lpdwProcessId);

  [DllImport("user32.dll")]
  public static extern bool IsIconic(IntPtr hWnd);

  [DllImport("user32.dll")]
  public static extern bool ShowWindow(IntPtr hWnd, int nCmdShow);

  [DllImport("user32.dll")]
  public static extern bool SetWindowPos(IntPtr hWnd, IntPtr hWndInsertAfter, int X, int Y, int cx, int cy, uint uFlags);

  [DllImport("user32.dll")]
  public static extern void SwitchToThisWindow(IntPtr hWnd, bool fAltTab);

  [DllImport("user32.dll")]
  public static extern bool SetForegroundWindow(IntPtr hWnd);

  public static readonly IntPtr HWND_TOPMOST = new IntPtr(-1);
  public const uint SWP_NOSIZE = 0x0001;
  public const uint SWP_NOMOVE = 0x0002;
  public const uint SWP_NOACTIVATE = 0x0010;
  public const uint SWP_SHOWWINDOW = 0x0040;
}
"@

function Test-AntigravityForeground {
  try {
    $hwnd = [MavityWin32]::GetForegroundWindow()
    if ($hwnd -eq [IntPtr]::Zero) { return $false }
    [uint32]$fgPid = 0
    [void][MavityWin32]::GetWindowThreadProcessId($hwnd, [ref]$fgPid)
    if ($fgPid -eq 0) { return $false }
    $proc = Get-Process -Id $fgPid -ErrorAction SilentlyContinue
    if ($proc -and $proc.ProcessName -ieq 'Antigravity') {
      return -not ([MavityWin32]::IsIconic($hwnd))
    }
  } catch {}
  return $false
}

function Focus-AntigravityWindow {
  try {
    $procs = Get-Process -Name 'Antigravity' -ErrorAction SilentlyContinue | Where-Object { $_.MainWindowHandle -ne [IntPtr]::Zero }
    $target = $procs | Select-Object -First 1
    if ($target) {
      $h = $target.MainWindowHandle
      if ([MavityWin32]::IsIconic($h)) {
        [void][MavityWin32]::ShowWindow($h, 9) # SW_RESTORE
      }
      [MavityWin32]::SwitchToThisWindow($h, $true)
      [void][MavityWin32]::SetForegroundWindow($h)
    }
  } catch {}
}

function ConvertTo-WpfColor {
  param([string]$CssColor, [string]$FallbackHex)
  try {
    if ($CssColor) {
      $c = $CssColor.Trim()
      if ($c -match '^#[0-9a-fA-F]{6}$') {
        return [System.Windows.Media.ColorConverter]::ConvertFromString($c)
      }
      if ($c -match '^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)') {
        $r = [byte][Math]::Min(255, [int]$Matches[1])
        $g = [byte][Math]::Min(255, [int]$Matches[2])
        $b = [byte][Math]::Min(255, [int]$Matches[3])
        return [System.Windows.Media.Color]::FromRgb($r, $g, $b)
      }
    }
  } catch {}
  return [System.Windows.Media.ColorConverter]::ConvertFromString($FallbackHex)
}

function Format-Elapsed {
  param([int64]$Ms)
  $sec = [Math]::Max(0, [Math]::Floor($Ms / 1000))
  $h = [Math]::Floor($sec / 3600)
  $m = [Math]::Floor(($sec % 3600) / 60)
  $s = $sec % 60
  if ($h -gt 0) {
    return ('{0:00}:{1:00}:{2:00}' -f $h, $m, $s)
  }
  return ('{0:00}:{1:00}' -f $m, $s)
}

[xml]$xaml = @"
<Window xmlns="http://schemas.microsoft.com/winfx/2006/xaml/presentation"
        xmlns:x="http://schemas.microsoft.com/winfx/2006/xaml"
        WindowStyle="None"
        AllowsTransparency="True"
        Background="Transparent"
        Topmost="True"
        ShowInTaskbar="False"
        ShowActivated="False"
        ResizeMode="NoResize"
        SizeToContent="WidthAndHeight"
        UseLayoutRounding="True"
        SnapsToDevicePixels="True"
        Opacity="1">
  <StackPanel Orientation="Horizontal" Margin="14,6,14,18" VerticalAlignment="Top">
    <Border x:Name="MainPill"
            Height="34"
            MinWidth="116"
            MaxWidth="344"
            CornerRadius="17"
            BorderThickness="1"
            Background="#F4ECF0E6"
            BorderBrush="#883D7A5A"
            Padding="7,0,12,0"
            Cursor="Hand">
      <Border.Effect>
        <DropShadowEffect BlurRadius="18" ShadowDepth="4" Direction="270" Opacity="0.20" Color="#000000"/>
      </Border.Effect>
      <DockPanel LastChildFill="True" VerticalAlignment="Center">
        <Border x:Name="DotWrap" DockPanel.Dock="Left" Width="22" Height="22" CornerRadius="11" Background="#243D7A5A" Margin="0,0,8,0" VerticalAlignment="Center">
          <Ellipse x:Name="Dot" Width="8" Height="8" Fill="#3D7A5A" HorizontalAlignment="Center" VerticalAlignment="Center"/>
        </Border>
        <TextBlock x:Name="TimerText"
                   DockPanel.Dock="Right"
                   Text=""
                   FontFamily="Segoe UI Variable Text, Segoe UI, Microsoft YaHei UI"
                   FontSize="11.5"
                   FontWeight="SemiBold"
                   Foreground="#3D7A5A"
                   VerticalAlignment="Center"
                   Margin="10,0,0,0"/>
        <TextBlock x:Name="TitleText"
                   Text="Mavity"
                   FontFamily="Segoe UI Variable Text, Segoe UI, Microsoft YaHei UI"
                   FontSize="12"
                   FontWeight="Medium"
                   Foreground="#1D2822"
                   TextTrimming="CharacterEllipsis"
                   MaxWidth="215"
                   VerticalAlignment="Center"/>
      </DockPanel>
    </Border>
    <Border x:Name="SatBubble"
            Height="34"
            Width="34"
            CornerRadius="17"
            BorderThickness="1"
            Background="#F4ECF0E6"
            BorderBrush="#883D7A5A"
            Margin="7,0,0,0"
            Visibility="Collapsed"
            Cursor="Hand">
      <Border.Effect>
        <DropShadowEffect BlurRadius="16" ShadowDepth="4" Direction="270" Opacity="0.18" Color="#000000"/>
      </Border.Effect>
      <TextBlock x:Name="SatText"
                 Text="+1"
                 FontFamily="Segoe UI Variable Text, Segoe UI"
                 FontSize="11"
                 FontWeight="Bold"
                 Foreground="#3D7A5A"
                 HorizontalAlignment="Center"
                 VerticalAlignment="Center"/>
    </Border>
  </StackPanel>
</Window>
"@

$app = New-Object System.Windows.Application
$app.ShutdownMode = [System.Windows.ShutdownMode]::OnExplicitShutdown

$reader = New-Object System.Xml.XmlNodeReader $xaml
$window = [Windows.Markup.XamlReader]::Load($reader)

$mainPill  = $window.FindName('MainPill')
$dotWrap   = $window.FindName('DotWrap')
$dot       = $window.FindName('Dot')
$titleText = $window.FindName('TitleText')
$timerText = $window.FindName('TimerText')
$satBubble = $window.FindName('SatBubble')
$satText   = $window.FindName('SatText')

$script:lastState = $null
$script:failCount = 0
$script:isShown = $false
$script:pulseStep = 0
$script:hwnd = [IntPtr]::Zero

function Center-WindowTop {
  try {
    $window.UpdateLayout()
    # SystemParameters.WorkArea always targets the Primary Monitor (DIP-scaled, respects multi-monitor & top taskbar)
    $wa = [System.Windows.SystemParameters]::WorkArea
    $w = $window.ActualWidth
    if ($w -le 0) { $w = 180 }
    $window.Left = [Math]::Round($wa.Left + ($wa.Width - $w) / 2)
    $window.Top = [Math]::Round($wa.Top + 6)
  } catch {}
}

function Set-IslandVisible {
  param([bool]$Show)
  if ($script:hwnd -eq [IntPtr]::Zero) {
    $helper = New-Object System.Windows.Interop.WindowInteropHelper($window)
    $script:hwnd = $helper.Handle
  }
  if ($Show) {
    Center-WindowTop
    if (-not $script:isShown) {
      $script:isShown = $true
      # SW_SHOWNOACTIVATE (4) overrides inherited SW_HIDE from hidden powershell host without stealing focus
      [void][MavityWin32]::ShowWindow($script:hwnd, 4)
      [void][MavityWin32]::SetWindowPos(
        $script:hwnd,
        [MavityWin32]::HWND_TOPMOST,
        0, 0, 0, 0,
        ([MavityWin32]::SWP_NOMOVE -bor [MavityWin32]::SWP_NOSIZE -bor [MavityWin32]::SWP_NOACTIVATE -bor [MavityWin32]::SWP_SHOWWINDOW)
      )
      $anim = New-Object System.Windows.Media.Animation.DoubleAnimation(0.0, 1.0, (New-Object System.Windows.Duration([TimeSpan]::FromMilliseconds(220))))
      $window.BeginAnimation([System.Windows.UIElement]::OpacityProperty, $anim)
    }
  } else {
    if ($script:isShown) {
      $script:isShown = $false
      [void][MavityWin32]::ShowWindow($script:hwnd, 0) # SW_HIDE
    }
  }
}

$mainPill.Add_MouseLeftButtonUp({ Focus-AntigravityWindow })
$satBubble.Add_MouseLeftButtonUp({ Focus-AntigravityWindow })
$window.Add_SizeChanged({ Center-WindowTop })

$webClient = New-Object System.Net.WebClient
$webClient.Encoding = [System.Text.Encoding]::UTF8

function Update-IslandUI {
  $st = $script:lastState
  if (-not $st) {
    Set-IslandVisible $false
    return
  }

  $mode = if ($st.desktopMode) { [string]$st.desktopMode } else { 'background' }
  if ($mode -eq 'off') {
    Set-IslandVisible $false
    return
  }

  $agyActive = Test-AntigravityForeground
  $tasks = @()
  if ($st.tasks) { $tasks = @($st.tasks) }

  $waiting = @($tasks | Where-Object { $_.status -eq 'waiting' })
  $running = @($tasks | Where-Object { $_.status -eq 'running' })
  $blocked = @($tasks | Where-Object { $_.status -eq 'blocked' })
  $done    = @($tasks | Where-Object { $_.status -eq 'done' })
  $active  = @($waiting + $running)

  # Foreground/background auto-relay:
  $shouldShow = $false
  if ($mode -eq 'always') {
    $shouldShow = $true
  } elseif ($mode -eq 'background') {
    $shouldShow = (-not $agyActive)
  }

  if (-not $shouldShow) {
    Set-IslandVisible $false
    return
  }

  # Theme colors synced from Mavity
  $bgCol = ConvertTo-WpfColor ($st.theme.bg) '#ECF0E6'
  $bgCol = [System.Windows.Media.Color]::FromArgb(244, $bgCol.R, $bgCol.G, $bgCol.B)
  $fgCol = ConvertTo-WpfColor ($st.theme.fg) '#1D2822'
  $priCol = ConvertTo-WpfColor ($st.theme.primary) '#3D7A5A'
  $mutedCol = ConvertTo-WpfColor ($st.theme.muted) '#617469'

  $accentCol = $priCol
  $nowMs = [DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds()
  $isZh = ($st.locale -eq 'zh')

  $zhWait = ([string]([char]0x5F85) + [char]0x786E + [char]0x8BA4 + ' ' + [char]0x00B7 + ' ')
  $zhBlock = ([string]([char]0x4EFB) + [char]0x52A1 + [char]0x53D7 + [char]0x963B + ' ' + [char]0x00B7 + ' ')
  $zhDone = ([string]([char]0x5DF2) + [char]0x5B8C + [char]0x6210 + ' ' + [char]0x00B7 + ' ')
  $zhIdle = ('Antigravity ' + [char]0x00B7 + ' ' + [char]0x7A7A + [char]0x95F2)

  if ($active.Count -gt 0) {
    $cur = $active[0]
    if ($cur.status -eq 'waiting') {
      $accentCol = [System.Windows.Media.Color]::FromRgb(217, 147, 11)
      $prefix = if ($isZh) { $zhWait } else { 'Needs Approval - ' }
      $titleText.Text = $prefix + [string]$cur.title
    } else {
      $titleText.Text = [string]$cur.title
    }
    $elapsed = $nowMs - [int64]$cur.startedAt
    $timerText.Text = Format-Elapsed $elapsed
    $timerText.Visibility = [System.Windows.Visibility]::Visible
  } elseif ($blocked.Count -gt 0) {
    $accentCol = [System.Windows.Media.Color]::FromRgb(220, 76, 70)
    $prefix = if ($isZh) { $zhBlock } else { 'Task Blocked - ' }
    $titleText.Text = $prefix + [string]$blocked[0].title
    $timerText.Text = ''
    $timerText.Visibility = [System.Windows.Visibility]::Collapsed
  } elseif ($done.Count -gt 0) {
    $accentCol = [System.Windows.Media.Color]::FromRgb(88, 152, 63)
    $prefix = if ($isZh) { $zhDone } else { 'Done - ' }
    $titleText.Text = $prefix + [string]$done[0].title
    $timerText.Text = ''
    $timerText.Visibility = [System.Windows.Visibility]::Collapsed
  } else {
    $accentCol = $mutedCol
    $titleText.Text = if ($isZh) { $zhIdle } else { 'Antigravity - Idle' }
    $timerText.Text = ''
    $timerText.Visibility = [System.Windows.Visibility]::Collapsed
  }

  $borderCol = [System.Windows.Media.Color]::FromArgb(148, $accentCol.R, $accentCol.G, $accentCol.B)
  $dotBgCol  = [System.Windows.Media.Color]::FromArgb(38, $accentCol.R, $accentCol.G, $accentCol.B)

  $mainPill.Background = New-Object System.Windows.Media.SolidColorBrush $bgCol
  $mainPill.BorderBrush = New-Object System.Windows.Media.SolidColorBrush $borderCol
  $dotWrap.Background = New-Object System.Windows.Media.SolidColorBrush $dotBgCol
  $dot.Fill = New-Object System.Windows.Media.SolidColorBrush $accentCol
  $titleText.Foreground = New-Object System.Windows.Media.SolidColorBrush $fgCol
  $timerText.Foreground = New-Object System.Windows.Media.SolidColorBrush $accentCol

  if ($active.Count -gt 0) {
    $script:pulseStep = ($script:pulseStep + 1) % 2
    $dot.Opacity = if ($script:pulseStep -eq 0) { 1.0 } else { 0.42 }
  } else {
    $dot.Opacity = 0.78
  }

  if ($active.Count -ge 2) {
    $satText.Text = '+' + ($active.Count - 1)
    $satBubble.Background = New-Object System.Windows.Media.SolidColorBrush $bgCol
    $satBubble.BorderBrush = New-Object System.Windows.Media.SolidColorBrush $borderCol
    $satText.Foreground = New-Object System.Windows.Media.SolidColorBrush $accentCol
    $satBubble.Visibility = [System.Windows.Visibility]::Visible
  } else {
    $satBubble.Visibility = [System.Windows.Visibility]::Collapsed
  }

  Set-IslandVisible $true
}

# Create HWND cleanly up front, then immediately hide via SW_HIDE so SW_SHOWNOACTIVATE works 100% reliably
$window.Show()
$helperInit = New-Object System.Windows.Interop.WindowInteropHelper($window)
$script:hwnd = $helperInit.Handle
[void][MavityWin32]::ShowWindow($script:hwnd, 0)

# Fast foreground-check & UI timer (300ms for instant relay when minimizing/switching apps)
$uiTimer = New-Object System.Windows.Threading.DispatcherTimer
$uiTimer.Interval = [TimeSpan]::FromMilliseconds(300)
$uiTimer.Add_Tick({ Update-IslandUI })

# Bridge state poll timer (900ms)
$pollTimer = New-Object System.Windows.Threading.DispatcherTimer
$pollTimer.Interval = [TimeSpan]::FromMilliseconds(900)
$pollTimer.Add_Tick({
  try {
    $json = $webClient.DownloadString("http://127.0.0.1:$BridgePort/api/island/state")
    $parsed = $json | ConvertFrom-Json
    $script:lastState = $parsed
    $script:failCount = 0
  } catch {
    $script:failCount++
    if ($script:failCount -ge 16) {
      $pollTimer.Stop()
      $uiTimer.Stop()
      $window.Close()
      $app.Shutdown()
    }
  }
})

$window.Add_Closed({
  try { $mutex.ReleaseMutex() } catch {}
  try { $mutex.Dispose() } catch {}
})

$pollTimer.Start()
$uiTimer.Start()
[void]$app.Run()
