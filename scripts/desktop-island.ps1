# Mavity - Desktop Dynamic Island (WWDC 2023 Full Motion & Concentricity WPF Edition)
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
  [StructLayout(LayoutKind.Sequential)]
  public struct RECT { public int Left; public int Top; public int Right; public int Bottom; }

  [StructLayout(LayoutKind.Sequential)]
  public struct POINT { public int X; public int Y; }

  [DllImport("user32.dll")]
  public static extern IntPtr GetForegroundWindow();

  [DllImport("user32.dll")]
  public static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint lpdwProcessId);

  [DllImport("user32.dll")]
  public static extern bool IsIconic(IntPtr hWnd);

  [DllImport("user32.dll")]
  public static extern bool IsWindowVisible(IntPtr hWnd);

  [DllImport("user32.dll")]
  public static extern bool IsWindow(IntPtr hWnd);

  [DllImport("user32.dll")]
  public static extern bool GetWindowRect(IntPtr hWnd, out RECT lpRect);

  [DllImport("user32.dll")]
  public static extern IntPtr WindowFromPoint(POINT pt);

  [DllImport("user32.dll")]
  public static extern IntPtr GetAncestor(IntPtr hWnd, uint gaFlags);

  [DllImport("user32.dll")]
  public static extern bool ShowWindow(IntPtr hWnd, int nCmdShow);

  [DllImport("user32.dll")]
  public static extern bool SetWindowPos(IntPtr hWnd, IntPtr hWndInsertAfter, int X, int Y, int cx, int cy, uint uFlags);

  [DllImport("user32.dll")]
  public static extern void SwitchToThisWindow(IntPtr hWnd, bool fAltTab);

  [DllImport("user32.dll")]
  public static extern bool SetForegroundWindow(IntPtr hWnd);

  [DllImport("user32.dll")]
  public static extern short GetAsyncKeyState(int vKey);

  [DllImport("user32.dll")]
  public static extern int GetWindowLong(IntPtr hWnd, int nIndex);

  [DllImport("user32.dll", CharSet = CharSet.Auto)]
  public static extern int GetClassName(IntPtr hWnd, System.Text.StringBuilder lpClassName, int nMaxCount);

  public static readonly IntPtr HWND_TOPMOST = new IntPtr(-1);
  public const int GWL_EXSTYLE = -20;
  public const int WS_EX_TOPMOST = 0x00000008;
  public const uint SWP_NOSIZE = 0x0001;
  public const uint SWP_NOMOVE = 0x0002;
  public const uint SWP_NOACTIVATE = 0x0010;
  public const uint SWP_SHOWWINDOW = 0x0040;
}
"@

function Test-IsScreenshotOverlay {
  param([IntPtr]$Hwnd, [string]$ProcName)
  if ($ProcName -imatch '^(Snipaste|ScreenClippingHost|SnippingTool|PixPin|ShareX|FSCapture|Flameshot|Greenshot|Lightshot|WeChatScreenShot)$') {
    return $true
  }
  try {
    $root = [MavityWin32]::GetAncestor($Hwnd, 2)
    if ($root -eq [IntPtr]::Zero) { $root = $Hwnd }
    $sb = New-Object System.Text.StringBuilder 128
    [void][MavityWin32]::GetClassName($root, $sb, $sb.Capacity)
    $cls = $sb.ToString()
    if ($cls -imatch 'Snapshot|ScreenShot|ScreenCapture|CaptureWnd|ClipWnd|ScreenClip') {
      return $true
    }
    if ($ProcName -imatch '^(WeChat|Weixin|QQ|TIM|WXWork|DingTalk|Feishu|Lark)$') {
      $exStyle = [MavityWin32]::GetWindowLong($root, [MavityWin32]::GWL_EXSTYLE)
      if (($exStyle -band [MavityWin32]::WS_EX_TOPMOST) -ne 0) {
        $r = New-Object MavityWin32+RECT
        if ([MavityWin32]::GetWindowRect($root, [ref]$r)) {
          $rw = $r.Right - $r.Left
          $rh = $r.Bottom - $r.Top
          $sw = [System.Windows.Forms.Screen]::PrimaryScreen.Bounds.Width
          $sh = [System.Windows.Forms.Screen]::PrimaryScreen.Bounds.Height
          if ($rw -ge ($sw * 0.92) -and $rh -ge ($sh * 0.92)) {
            return $true
          }
        }
      }
    }
  } catch {}
  return $false
}

$script:cachedAgyHwnd = [IntPtr]::Zero
$script:cachedAgyPid = 0

function Get-AntigravityMainWindow {
  if ($script:cachedAgyHwnd -ne [IntPtr]::Zero -and [MavityWin32]::IsWindow($script:cachedAgyHwnd) -and [MavityWin32]::IsWindowVisible($script:cachedAgyHwnd)) {
    return $script:cachedAgyHwnd
  }
  $agy = Get-Process -Name 'Antigravity' -ErrorAction SilentlyContinue | Where-Object { $_.MainWindowHandle -ne [IntPtr]::Zero } | Select-Object -First 1
  if ($agy) {
    $script:cachedAgyHwnd = $agy.MainWindowHandle
    $script:cachedAgyPid = [uint32]$agy.Id
    return $script:cachedAgyHwnd
  }
  $script:cachedAgyHwnd = [IntPtr]::Zero
  $script:cachedAgyPid = 0
  return [IntPtr]::Zero
}

function Test-AntigravityVisibleOnScreen {
  try {
    $hAgy = Get-AntigravityMainWindow
    # 1. Check foreground window first
    $fg = [MavityWin32]::GetForegroundWindow()
    if ($fg -ne [IntPtr]::Zero) {
      if ($hAgy -ne [IntPtr]::Zero -and $fg -eq $hAgy -and -not ([MavityWin32]::IsIconic($fg))) {
        return $true
      }
      [uint32]$fgPid = 0
      [void][MavityWin32]::GetWindowThreadProcessId($fg, [ref]$fgPid)
      if ($fgPid -ne 0) {
        if ($script:cachedAgyPid -ne 0 -and $fgPid -eq $script:cachedAgyPid -and -not ([MavityWin32]::IsIconic($fg))) {
          return $true
        }
        $fgProc = Get-Process -Id $fgPid -ErrorAction SilentlyContinue
        if ($fgProc) {
          if ($fgProc.ProcessName -ieq 'Antigravity' -and -not ([MavityWin32]::IsIconic($fg))) {
            return $true
          }
          # Transient Windows shell & screenshot tool overlays (Alt+Tab, Taskbar, Start Menu, Snipaste, WeChat/QQ screenshot, etc.):
          # don't pop up Desktop Island if Antigravity isn't minimized!
          $isShellOverlay = $fgProc.ProcessName -imatch '^(explorer|ShellExperienceHost|SearchHost|StartMenuExperienceHost)$'
          if ($isShellOverlay -or (Test-IsScreenshotOverlay -Hwnd $fg -ProcName $fgProc.ProcessName)) {
            if ($hAgy -ne [IntPtr]::Zero -and -not ([MavityWin32]::IsIconic($hAgy)) -and [MavityWin32]::IsWindowVisible($hAgy)) {
              return $true
            }
          }
        }
      }
    }

    # 2. Geometric occlusion check: is Antigravity's in-app island area still unobscured on screen?
    if ($hAgy -eq [IntPtr]::Zero) { return $false }
    if ([MavityWin32]::IsIconic($hAgy) -or -not ([MavityWin32]::IsWindowVisible($hAgy))) {
      return $false
    }

    $rect = New-Object MavityWin32+RECT
    if ([MavityWin32]::GetWindowRect($hAgy, [ref]$rect)) {
      $w = $rect.Right - $rect.Left
      $h = $rect.Bottom - $rect.Top
      if ($w -gt 200 -and $h -gt 200) {
        $midX = [int]($rect.Left + $w / 2)
        $sampleY = [int]($rect.Top + 66)
        foreach ($dx in @(-80, 0, 80)) {
          $pt = New-Object MavityWin32+POINT
          $pt.X = $midX + $dx
          $pt.Y = $sampleY
          $hit = [MavityWin32]::WindowFromPoint($pt)
          if ($hit -ne [IntPtr]::Zero -and $hit -ne $script:hwnd) {
            $root = [MavityWin32]::GetAncestor($hit, 2) # GA_ROOT
            if ($root -eq $hAgy -or $hit -eq $hAgy) {
              return $true
            }
            [uint32]$hitPid = 0
            [void][MavityWin32]::GetWindowThreadProcessId($hit, [ref]$hitPid)
            if ($script:cachedAgyPid -ne 0 -and $hitPid -eq $script:cachedAgyPid) { return $true }
            if ($hitPid -ne 0) {
              $hitProc = Get-Process -Id $hitPid -ErrorAction SilentlyContinue
              if ($hitProc -and (Test-IsScreenshotOverlay -Hwnd $hit -ProcName $hitProc.ProcessName)) {
                return $true
              }
            }
          }
        }
      }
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

function Blend-Color {
  param($C1, $C2, [double]$Ratio, [byte]$Alpha = 255)
  $r = [byte][Math]::Round($C1.R * (1 - $Ratio) + $C2.R * $Ratio)
  $g = [byte][Math]::Round($C1.G * (1 - $Ratio) + $C2.G * $Ratio)
  $b = [byte][Math]::Round($C1.B * (1 - $Ratio) + $C2.B * $Ratio)
  return [System.Windows.Media.Color]::FromArgb($Alpha, $r, $g, $b)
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

function Get-TaskGlyphKind {
  param([string]$Status, [string]$Title, [string]$Subtext)
  if ($Status -eq 'idle') { return 'idle' }
  if ($Status -eq 'waiting' -or $Status -eq 'blocked') { return 'alert' }
  if ($Status -eq 'done') { return 'check' }
  $comb = ([string]$Title) + ' ' + ([string]$Subtext)
  if ($comb -match '(using browser|browser)') { return 'globe' }
  if ($comb -match '(^\[IDE\]|\bIDE\b)') { return 'terminal' }
  return 'wave'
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
        Width="460"
        Height="380"
        UseLayoutRounding="True"
        SnapsToDevicePixels="True"
        Opacity="1">
  <Grid Background="Transparent">
    <StackPanel x:Name="DockPanelRoot"
                Orientation="Horizontal"
                HorizontalAlignment="Center"
                VerticalAlignment="Top"
                Margin="0,16,0,0"
                Opacity="0"
                IsHitTestVisible="False"
                RenderTransformOrigin="0.5,0">
      <StackPanel.RenderTransform>
        <TransformGroup>
          <ScaleTransform x:Name="DockScale" ScaleX="1" ScaleY="1"/>
          <TranslateTransform x:Name="DockSlide" Y="-24"/>
        </TransformGroup>
      </StackPanel.RenderTransform>

      <Border x:Name="MainPill"
              Width="292"
              CornerRadius="17"
              BorderThickness="1"
              Background="#FAECF0E6"
              BorderBrush="#883D7A5A">
        <Border.Effect>
          <DropShadowEffect BlurRadius="10" ShadowDepth="2" Direction="270" Opacity="0.11" RenderingBias="Performance" Color="#000000"/>
        </Border.Effect>
        <StackPanel>
          <!-- Top Compact Pill Bar (Concentric 6px inset on 34px height = 22px circle) -->
          <Grid x:Name="TopBar" Height="34" Background="Transparent" Cursor="Hand">
            <DockPanel LastChildFill="True" Margin="6,0,12,0" VerticalAlignment="Center">
              <Border x:Name="LeadBadge" DockPanel.Dock="Left" Width="22" Height="22" CornerRadius="11" Background="#243D7A5A" Margin="0,0,8,0" VerticalAlignment="Center">
                <Grid>
                  <StackPanel x:Name="WavePanel" Orientation="Horizontal" HorizontalAlignment="Center" VerticalAlignment="Center" Visibility="Visible">
                    <Border x:Name="Wave1" Width="2" Height="5" CornerRadius="1" Background="#3D7A5A" Margin="0,0,2,0" VerticalAlignment="Center"/>
                    <Border x:Name="Wave2" Width="2" Height="10" CornerRadius="1" Background="#3D7A5A" Margin="0,0,2,0" VerticalAlignment="Center"/>
                    <Border x:Name="Wave3" Width="2" Height="6" CornerRadius="1" Background="#3D7A5A" VerticalAlignment="Center"/>
                  </StackPanel>
                  <Ellipse x:Name="IdleDot" Width="7" Height="7" Fill="#617469" HorizontalAlignment="Center" VerticalAlignment="Center" Visibility="Collapsed"/>
                  <Path x:Name="GlobeIcon" Data="M8,2.25 A5.75,5.75 0 1,1 7.99,2.25 M2.5,8 L13.5,8 M8,2.25 A8.5,8.5 0 0,1 8,13.75 M8,2.25 A8.5,8.5 0 0,0 8,13.75" Width="12" Height="12" Stretch="Uniform" Stroke="#3D7A5A" StrokeThickness="1.5" StrokeStartLineCap="Round" StrokeEndLineCap="Round" HorizontalAlignment="Center" VerticalAlignment="Center" Visibility="Collapsed"/>
                  <Path x:Name="TermIcon" Data="M2,4.5 L14,4.5 L14,13 L2,13 Z M4.75,6.8 L7,8.5 L4.75,10.2 M8.5,10.2 L11.25,10.2" Width="12" Height="12" Stretch="Uniform" Stroke="#3D7A5A" StrokeThickness="1.5" StrokeStartLineCap="Round" StrokeEndLineCap="Round" HorizontalAlignment="Center" VerticalAlignment="Center" Visibility="Collapsed"/>
                  <Path x:Name="AlertIcon" Data="M8,2.25 A5.75,5.75 0 1,1 7.99,2.25 M8,5.25 L8,8.5 M8,10.7 L8,11.1" Width="13" Height="13" Stretch="Uniform" Stroke="#D9930B" StrokeThickness="1.6" StrokeStartLineCap="Round" StrokeEndLineCap="Round" HorizontalAlignment="Center" VerticalAlignment="Center" Visibility="Collapsed"/>
                  <Path x:Name="CheckIcon" Data="M3.25,8.5 L6.5,11.75 L12.75,4.5" Width="13" Height="13" Stretch="Uniform" Stroke="#58983F" StrokeThickness="1.7" StrokeStartLineCap="Round" StrokeEndLineCap="Round" HorizontalAlignment="Center" VerticalAlignment="Center" Visibility="Collapsed"/>
                </Grid>
              </Border>

              <TextBlock x:Name="TimerText"
                         DockPanel.Dock="Right"
                         Text="00:00"
                         FontFamily="Segoe UI Variable Text, Segoe UI, Microsoft YaHei UI"
                         FontSize="11"
                         FontWeight="SemiBold"
                         Foreground="#3D7A5A"
                         VerticalAlignment="Center"
                         Margin="8,0,0,0"/>

              <Border x:Name="CountBadge" DockPanel.Dock="Left" CornerRadius="9" Background="#243D7A5A" Padding="6,1" Margin="0,0,6,0" VerticalAlignment="Center" Visibility="Collapsed">
                <TextBlock x:Name="CountBadgeText" Text="1/2" FontSize="10" FontWeight="SemiBold" Foreground="#3D7A5A"/>
              </Border>

              <TextBlock x:Name="TitleText"
                         Text="Mavity"
                         FontFamily="Microsoft YaHei UI, Segoe UI Variable Text, Segoe UI"
                         FontSize="11.5"
                         FontWeight="Medium"
                         Foreground="#1D2822"
                         TextTrimming="CharacterEllipsis"
                         VerticalAlignment="Center">
                <TextBlock.RenderTransform>
                  <TranslateTransform x:Name="TitleSlide" Y="0"/>
                </TextBlock.RenderTransform>
              </TextBlock>
            </DockPanel>
          </Grid>

          <!-- Exact-Height Spring Expandable Body (Height 0 <-> exactH + Opacity + Slide, GPU-friendly without nested BlurEffect) -->
          <Border x:Name="ExpandClip" Height="0" ClipToBounds="True">
            <Border x:Name="ExpandBody"
                    BorderThickness="0,1,0,0"
                    BorderBrush="#1A1D2822"
                    Padding="12,10,12,12"
                    Opacity="0">
              <Border.RenderTransform>
                <TranslateTransform x:Name="ExpandSlide" Y="-10"/>
              </Border.RenderTransform>
              <StackPanel x:Name="CardList"/>
            </Border>
          </Border>
        </StackPanel>
      </Border>

      <!-- Perfect-Circle 34x34 Liquid-Detach Satellite Bubble -->
      <Border x:Name="SatBubble"
              Height="34"
              Width="0"
              CornerRadius="17"
              BorderThickness="1"
              Background="#F4ECF0E6"
              BorderBrush="#883D7A5A"
              Margin="0"
              VerticalAlignment="Top"
              Opacity="0"
              RenderTransformOrigin="0.5,0.5"
              Cursor="Hand">
        <Border.RenderTransform>
          <TransformGroup>
            <ScaleTransform x:Name="SatScale" ScaleX="0.35" ScaleY="0.35"/>
            <TranslateTransform x:Name="SatSlide" X="-16"/>
          </TransformGroup>
        </Border.RenderTransform>
        <Border.Effect>
          <DropShadowEffect BlurRadius="10" ShadowDepth="2" Direction="270" Opacity="0.10" RenderingBias="Performance" Color="#000000"/>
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
  </Grid>
</Window>
"@

$app = New-Object System.Windows.Application
$app.ShutdownMode = [System.Windows.ShutdownMode]::OnExplicitShutdown

$reader = New-Object System.Xml.XmlNodeReader $xaml
$window = [Windows.Markup.XamlReader]::Load($reader)

$dockPanelRoot  = $window.FindName('DockPanelRoot')
$dockScale      = $window.FindName('DockScale')
$dockSlide      = $window.FindName('DockSlide')
$mainPill       = $window.FindName('MainPill')
$topBar         = $window.FindName('TopBar')
$leadBadge      = $window.FindName('LeadBadge')
$wavePanel      = $window.FindName('WavePanel')
$wave1          = $window.FindName('Wave1')
$wave2          = $window.FindName('Wave2')
$wave3          = $window.FindName('Wave3')
$idleDot        = $window.FindName('IdleDot')
$globeIcon      = $window.FindName('GlobeIcon')
$termIcon       = $window.FindName('TermIcon')
$alertIcon      = $window.FindName('AlertIcon')
$checkIcon      = $window.FindName('CheckIcon')
$countBadge     = $window.FindName('CountBadge')
$countBadgeText = $window.FindName('CountBadgeText')
$titleText      = $window.FindName('TitleText')
$titleSlide     = $window.FindName('TitleSlide')
$timerText      = $window.FindName('TimerText')
$expandClip     = $window.FindName('ExpandClip')
$expandBody     = $window.FindName('ExpandBody')
$expandSlide    = $window.FindName('ExpandSlide')
$cardList       = $window.FindName('CardList')
$satBubble      = $window.FindName('SatBubble')
$satScale       = $window.FindName('SatScale')
$satSlide       = $window.FindName('SatSlide')
$satText        = $window.FindName('SatText')

function Start-WaveBar {
  param($Bar, [int]$DelayMs)
  $anim = New-Object System.Windows.Media.Animation.DoubleAnimation
  $anim.From = 4.0
  $anim.To = 11.0
  $anim.Duration = New-Object System.Windows.Duration([TimeSpan]::FromMilliseconds(520))
  $anim.BeginTime = [TimeSpan]::FromMilliseconds($DelayMs)
  $anim.AutoReverse = $true
  $anim.RepeatBehavior = [System.Windows.Media.Animation.RepeatBehavior]::Forever
  $ease = New-Object System.Windows.Media.Animation.SineEase
  $ease.EasingMode = [System.Windows.Media.Animation.EasingMode]::EaseInOut
  $anim.EasingFunction = $ease
  $Bar.BeginAnimation([System.Windows.FrameworkElement]::HeightProperty, $anim)
}
Start-WaveBar $wave1 0
Start-WaveBar $wave2 180
Start-WaveBar $wave3 360

$script:lastState = $null
$script:failCount = 0
$script:isShown = $false
$script:pendingShow = $null
$script:pendingCount = 0
$script:isExpanded = $false
$script:isHovering = $false
$script:satShown = $false
$script:carouselIdx = 0
$script:targetWidth = 292.0
$script:lastTitleStr = ''
$script:hwnd = [IntPtr]::Zero
$script:lastCardSig = ''
$script:cardTitleMap = @{}
$script:cardMetaMap = @{}
$script:curRadius = 17.0
$script:targetRadius = 17.0
$script:animBusyUntil = 0
$script:lastThemeSig = ''
$script:pollInFlight = $false
$script:cachedExpandH = 0.0
$script:collapsedTargetWidth = 292.0

function Anchor-PrimaryMonitor {
  try {
    $wa = [System.Windows.SystemParameters]::WorkArea
    $window.Left = [Math]::Round($wa.Left + ($wa.Width - $window.Width) / 2)
    $window.Top = [Math]::Round($wa.Top - 8)
  } catch {}
}

function Animate-Double {
  param($Target, $Prop, [double]$To, [int]$Ms, [string]$EaseType = 'Back', [double]$Amp = 0.28)
  $anim = New-Object System.Windows.Media.Animation.DoubleAnimation
  $anim.To = $To
  $anim.Duration = New-Object System.Windows.Duration([TimeSpan]::FromMilliseconds($Ms))
  [System.Windows.Media.Animation.Timeline]::SetDesiredFrameRate($anim, 60)
  if ($EaseType -eq 'Back') {
    $ease = New-Object System.Windows.Media.Animation.BackEase
    $ease.EasingMode = [System.Windows.Media.Animation.EasingMode]::EaseOut
    $ease.Amplitude = $Amp
    $anim.EasingFunction = $ease
  } elseif ($EaseType -eq 'Cubic') {
    $ease = New-Object System.Windows.Media.Animation.CubicEase
    $ease.EasingMode = [System.Windows.Media.Animation.EasingMode]::EaseOut
    $anim.EasingFunction = $ease
  }
  $Target.BeginAnimation($Prop, $anim)
}

function Mark-AnimBusy {
  param([int]$Ms = 520)
  $until = [DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds() + $Ms
  if ($until -gt $script:animBusyUntil) { $script:animBusyUntil = $until }
}

function Trigger-TactilePop {
  $aX = New-Object System.Windows.Media.Animation.DoubleAnimation(0.962, 1.0, (New-Object System.Windows.Duration([TimeSpan]::FromMilliseconds(420))))
  $aY = New-Object System.Windows.Media.Animation.DoubleAnimation(0.962, 1.0, (New-Object System.Windows.Duration([TimeSpan]::FromMilliseconds(420))))
  $ease = New-Object System.Windows.Media.Animation.BackEase
  $ease.EasingMode = [System.Windows.Media.Animation.EasingMode]::EaseOut
  $ease.Amplitude = 0.42
  $aX.EasingFunction = $ease
  $aY.EasingFunction = $ease
  $dockScale.BeginAnimation([System.Windows.Media.ScaleTransform]::ScaleXProperty, $aX)
  $dockScale.BeginAnimation([System.Windows.Media.ScaleTransform]::ScaleYProperty, $aY)
}

function Animate-PillWidth {
  param([double]$NewWidth)
  if ([Math]::Abs($script:targetWidth - $NewWidth) -lt 1.0) { return }
  $script:targetWidth = $NewWidth
  Animate-Double $mainPill ([System.Windows.FrameworkElement]::WidthProperty) $NewWidth 680 'Back' 0.34
}

function Set-SatelliteVisible {
  param([bool]$Visible)
  if ($Visible -eq $script:satShown) { return }
  $script:satShown = $Visible
  if ($Visible) {
    $satBubble.Margin = New-Object System.Windows.Thickness(8, 0, 0, 0)
    Animate-Double $satBubble ([System.Windows.FrameworkElement]::WidthProperty) 34.0 620 'Back' 0.36
    Animate-Double $satBubble ([System.Windows.UIElement]::OpacityProperty) 1.0 340 'Cubic'
    Animate-Double $satScale ([System.Windows.Media.ScaleTransform]::ScaleXProperty) 1.0 620 'Back' 0.36
    Animate-Double $satScale ([System.Windows.Media.ScaleTransform]::ScaleYProperty) 1.0 620 'Back' 0.36
    Animate-Double $satSlide ([System.Windows.Media.TranslateTransform]::XProperty) 0.0 620 'Back' 0.36
  } else {
    $satBubble.Margin = New-Object System.Windows.Thickness(0)
    Animate-Double $satBubble ([System.Windows.FrameworkElement]::WidthProperty) 0.0 380 'Cubic'
    Animate-Double $satBubble ([System.Windows.UIElement]::OpacityProperty) 0.0 220 'Cubic'
    Animate-Double $satScale ([System.Windows.Media.ScaleTransform]::ScaleXProperty) 0.35 340 'Cubic'
    Animate-Double $satScale ([System.Windows.Media.ScaleTransform]::ScaleYProperty) 0.35 340 'Cubic'
    Animate-Double $satSlide ([System.Windows.Media.TranslateTransform]::XProperty) -16.0 340 'Cubic'
  }
}

# Smooth 60fps CornerRadius morph timer (17 <-> 26) at Render priority
$radiusTimer = New-Object System.Windows.Threading.DispatcherTimer([System.Windows.Threading.DispatcherPriority]::Render)
$radiusTimer.Interval = [TimeSpan]::FromMilliseconds(16)
$radiusTimer.Add_Tick({
  $diff = $script:targetRadius - $script:curRadius
  if ([Math]::Abs($diff) -lt 0.25) {
    $script:curRadius = $script:targetRadius
    $mainPill.CornerRadius = New-Object System.Windows.CornerRadius($script:curRadius)
    $radiusTimer.Stop()
  } else {
    $script:curRadius += $diff * 0.22
    $mainPill.CornerRadius = New-Object System.Windows.CornerRadius($script:curRadius)
  }
})

$outsideClickTimer = New-Object System.Windows.Threading.DispatcherTimer
$outsideClickTimer.Interval = [TimeSpan]::FromMilliseconds(40)
$outsideClickTimer.Add_Tick({
  if (-not $script:isExpanded) {
    $outsideClickTimer.Stop()
    return
  }
  $lDown = ([MavityWin32]::GetAsyncKeyState(0x01) -band 0x8000) -ne 0
  $rDown = ([MavityWin32]::GetAsyncKeyState(0x02) -band 0x8000) -ne 0
  if (($lDown -or $rDown) -and (-not $mainPill.IsMouseOver) -and (-not $satBubble.IsMouseOver)) {
    Set-ExpandedState $false
  }
})

function Start-ExpandAnimations {
  param([double]$ExactH)
  Mark-AnimBusy 660
  Trigger-TactilePop
  $script:targetRadius = 26.0
  $radiusTimer.Start()
  $outsideClickTimer.Start()
  Set-SatelliteVisible $false
  Animate-Double $topBar ([System.Windows.FrameworkElement]::HeightProperty) 42 420 'Cubic'
  Animate-PillWidth 372
  Animate-Double $expandClip ([System.Windows.FrameworkElement]::HeightProperty) $ExactH 580 'Back' 0.28
  Animate-Double $expandBody ([System.Windows.UIElement]::OpacityProperty) 1.0 340 'Cubic'
  Animate-Double $expandSlide ([System.Windows.Media.TranslateTransform]::YProperty) 0.0 520 'Back' 0.24
}

function Set-ExpandedState {
  param([bool]$Expand)
  $script:isExpanded = $Expand
  if ($Expand) {
    $rebuilt = Update-ExpandedCards
    if ($rebuilt -or $script:cachedExpandH -lt 40.0) {
      $expandBody.Measure((New-Object System.Windows.Size(370, 1000)))
      $script:cachedExpandH = [Math]::Max(56.0, [Math]::Min(260.0, [Math]::Ceiling($expandBody.DesiredSize.Height)))
    }
    $targetH = $script:cachedExpandH
    if ($rebuilt) {
      # Defer animation start by 1 render frame after layout so WPF clock starts at t=0 with zero jump
      Mark-AnimBusy 700
      [void]$window.Dispatcher.BeginInvoke(
        [System.Windows.Threading.DispatcherPriority]::Loaded,
        [Action]{ if ($script:isExpanded) { Start-ExpandAnimations $targetH } }.GetNewClosure()
      )
    } else {
      Start-ExpandAnimations $targetH
    }
  } else {
    Mark-AnimBusy 460
    Trigger-TactilePop
    $outsideClickTimer.Stop()
    $script:targetRadius = 17.0
    $radiusTimer.Start()
    Animate-Double $topBar ([System.Windows.FrameworkElement]::HeightProperty) 34 360 'Cubic'
    Animate-Double $expandClip ([System.Windows.FrameworkElement]::HeightProperty) 0.0 400 'Cubic'
    Animate-Double $expandBody ([System.Windows.UIElement]::OpacityProperty) 0.0 200 'Cubic'
    Animate-Double $expandSlide ([System.Windows.Media.TranslateTransform]::YProperty) -10.0 300 'Cubic'
    if ($script:collapsedTargetWidth -gt 40.0) {
      Animate-PillWidth $script:collapsedTargetWidth
    }
  }
}

function Notify-BridgeJump {
  param([string]$TaskId, [string]$TaskTitle)
  try {
    $wc = New-Object System.Net.WebClient
    $wc.Encoding = [System.Text.Encoding]::UTF8
    $wc.Headers.Add('Content-Type', 'application/json; charset=utf-8')
    $payload = @{ taskId = $TaskId; title = $TaskTitle } | ConvertTo-Json -Compress
    $wc.UploadStringAsync([Uri]"http://127.0.0.1:$BridgePort/api/island/jump", 'POST', $payload)
  } catch {}
}

function Notify-BridgeHandoff {
  param([bool]$DesktopVisible)
  try {
    $wc = New-Object System.Net.WebClient
    $wc.Headers.Add('Content-Type', 'application/json')
    $body = if ($DesktopVisible) { '{"desktopVisible":true}' } else { '{"desktopVisible":false}' }
    $wc.UploadStringAsync([Uri]"http://127.0.0.1:$BridgePort/api/island/handoff", 'POST', $body)
  } catch {}
}

function Set-IslandVisible {
  param([bool]$Show, [bool]$Immediate = $false)
  # 2-tick hysteresis debounce absorbs transient Windows focus bounces (skipped when Immediate=$true)
  if ($Show -eq $script:isShown) {
    $script:pendingShow = $null
    $script:pendingCount = 0
    return
  }
  if (-not $Immediate) {
    if ($script:pendingShow -ne $Show) {
      $script:pendingShow = $Show
      $script:pendingCount = 1
      return
    }
    $script:pendingCount++
    if ($script:pendingCount -lt 2) { return }
  }
  $script:pendingShow = $null
  $script:pendingCount = 0

  if ($Show) {
    Anchor-PrimaryMonitor
    $script:isShown = $true
    $dockPanelRoot.IsHitTestVisible = $true
    Notify-BridgeHandoff $true
    Mark-AnimBusy 540
    [void][MavityWin32]::SetWindowPos(
      $script:hwnd,
      [MavityWin32]::HWND_TOPMOST,
      0, 0, 0, 0,
      ([MavityWin32]::SWP_NOMOVE -bor [MavityWin32]::SWP_NOSIZE -bor [MavityWin32]::SWP_NOACTIVATE)
    )
    Animate-Double $dockSlide ([System.Windows.Media.TranslateTransform]::YProperty) 0.0 480 'Back' 0.34
    Animate-Double $dockPanelRoot ([System.Windows.UIElement]::OpacityProperty) 1.0 240 'Cubic'
  } else {
    $script:isShown = $false
    $script:isExpanded = $false
    $outsideClickTimer.Stop()
    $dockPanelRoot.IsHitTestVisible = $false
    Notify-BridgeHandoff $false
    $script:curRadius = 17.0
    $script:targetRadius = 17.0
    $mainPill.CornerRadius = New-Object System.Windows.CornerRadius(17)
    $expandClip.BeginAnimation([System.Windows.FrameworkElement]::HeightProperty, $null)
    $expandClip.Height = 0
    $expandBody.Opacity = 0
    $topBar.BeginAnimation([System.Windows.FrameworkElement]::HeightProperty, $null)
    $topBar.Height = 34
    Animate-Double $dockSlide ([System.Windows.Media.TranslateTransform]::YProperty) -24.0 240 'Cubic'
    Animate-Double $dockPanelRoot ([System.Windows.UIElement]::OpacityProperty) 0.0 180 'Cubic'
  }
}

function New-TaskCard {
  param($Task, [bool]$IsZh, $CardBg, $CardHoverBg, $CardBorder, $CardHoverBorder, $FgBrush, $MutedBrush, $AccentCol, [string]$MetaText)

  $accentBrush = New-Object System.Windows.Media.SolidColorBrush $AccentCol; $accentBrush.Freeze()
  $iconBgBrush = New-Object System.Windows.Media.SolidColorBrush ([System.Windows.Media.Color]::FromArgb(36, $AccentCol.R, $AccentCol.G, $AccentCol.B)); $iconBgBrush.Freeze()
  $trackBgBrush = New-Object System.Windows.Media.SolidColorBrush ([System.Windows.Media.Color]::FromArgb(34, $AccentCol.R, $AccentCol.G, $AccentCol.B)); $trackBgBrush.Freeze()

  $card = New-Object System.Windows.Controls.Border
  $card.CornerRadius = New-Object System.Windows.CornerRadius(14)
  $card.BorderThickness = New-Object System.Windows.Thickness(1)
  $card.Background = $CardBg
  $card.BorderBrush = $CardBorder
  $card.Padding = New-Object System.Windows.Thickness(10, 9, 10, 9)
  $card.Margin = New-Object System.Windows.Thickness(0, 0, 0, 6)
  $card.Cursor = [System.Windows.Input.Cursors]::Hand

  # Tactile hover highlight
  $card.Add_MouseEnter({
    $this.Background = $CardHoverBg
    $this.BorderBrush = $CardHoverBorder
  }.GetNewClosure())
  $card.Add_MouseLeave({
    $this.Background = $CardBg
    $this.BorderBrush = $CardBorder
  }.GetNewClosure())

  $outer = New-Object System.Windows.Controls.StackPanel
  $row = New-Object System.Windows.Controls.DockPanel
  $row.LastChildFill = $true

  $iconWrap = New-Object System.Windows.Controls.Border
  $iconWrap.Width = 28
  $iconWrap.Height = 28
  $iconWrap.CornerRadius = New-Object System.Windows.CornerRadius(14)
  $iconWrap.Background = $iconBgBrush
  $iconWrap.Margin = New-Object System.Windows.Thickness(0, 0, 10, 0)
  [System.Windows.Controls.DockPanel]::SetDock($iconWrap, [System.Windows.Controls.Dock]::Left)

  $gKind = Get-TaskGlyphKind ([string]$Task.status) ([string]$Task.title) ([string]$Task.subtext)
  if ($gKind -eq 'wave') {
    $wp = New-Object System.Windows.Controls.StackPanel
    $wp.Orientation = [System.Windows.Controls.Orientation]::Horizontal
    $wp.HorizontalAlignment = [System.Windows.HorizontalAlignment]::Center
    $wp.VerticalAlignment = [System.Windows.VerticalAlignment]::Center
    foreach ($delay in @(0, 180, 360)) {
      $b = New-Object System.Windows.Controls.Border
      $b.Width = 2
      $b.Height = 6
      $b.CornerRadius = New-Object System.Windows.CornerRadius(1)
      $b.Background = $accentBrush
      $b.Margin = New-Object System.Windows.Thickness(1, 0, 1, 0)
      $b.VerticalAlignment = [System.Windows.VerticalAlignment]::Center
      Start-WaveBar $b $delay
      [void]$wp.Children.Add($b)
    }
    $iconWrap.Child = $wp
  } else {
    $p = New-Object System.Windows.Shapes.Path
    $p.Width = 13
    $p.Height = 13
    $p.Stretch = [System.Windows.Media.Stretch]::Uniform
    $p.Stroke = $accentBrush
    $p.StrokeThickness = 1.6
    $p.StrokeStartLineCap = [System.Windows.Media.PenLineCap]::Round
    $p.StrokeEndLineCap = [System.Windows.Media.PenLineCap]::Round
    $p.HorizontalAlignment = [System.Windows.HorizontalAlignment]::Center
    $p.VerticalAlignment = [System.Windows.VerticalAlignment]::Center
    $dStr = if ($gKind -eq 'globe') {
      'M8,2.25 A5.75,5.75 0 1,1 7.99,2.25 M2.5,8 L13.5,8 M8,2.25 A8.5,8.5 0 0,1 8,13.75 M8,2.25 A8.5,8.5 0 0,0 8,13.75'
    } elseif ($gKind -eq 'terminal') {
      'M2,4.5 L14,4.5 L14,13 L2,13 Z M4.75,6.8 L7,8.5 L4.75,10.2 M8.5,10.2 L11.25,10.2'
    } elseif ($gKind -eq 'check') {
      'M3.25,8.5 L6.5,11.75 L12.75,4.5'
    } else {
      'M8,2.25 A5.75,5.75 0 1,1 7.99,2.25 M8,5.25 L8,8.5 M8,10.7 L8,11.1'
    }
    $geom = [System.Windows.Media.Geometry]::Parse($dStr)
    if ($geom.CanFreeze) { $geom.Freeze() }
    $p.Data = $geom
    $iconWrap.Child = $p
  }
  [void]$row.Children.Add($iconWrap)

  $chev = New-Object System.Windows.Controls.TextBlock
  $chev.Text = [char]0x203A
  $chev.FontSize = 16
  $chev.Foreground = $MutedBrush
  $chev.VerticalAlignment = [System.Windows.VerticalAlignment]::Center
  $chev.Margin = New-Object System.Windows.Thickness(6, -2, 2, 0)
  [System.Windows.Controls.DockPanel]::SetDock($chev, [System.Windows.Controls.Dock]::Right)
  [void]$row.Children.Add($chev)

  $info = New-Object System.Windows.Controls.StackPanel
  $info.VerticalAlignment = [System.Windows.VerticalAlignment]::Center

  $tBlk = New-Object System.Windows.Controls.TextBlock
  $tBlk.Text = [string]$Task.title
  $tBlk.FontFamily = New-Object System.Windows.Media.FontFamily('Microsoft YaHei UI, Segoe UI Variable Text, Segoe UI')
  $tBlk.FontSize = 12.5
  $tBlk.FontWeight = [System.Windows.FontWeights]::SemiBold
  $tBlk.Foreground = $FgBrush
  $tBlk.TextTrimming = [System.Windows.TextTrimming]::CharacterEllipsis
  $script:cardTitleMap[[string]$Task.id] = $tBlk

  $mBlk = New-Object System.Windows.Controls.TextBlock
  $mBlk.Text = $MetaText
  $mBlk.FontFamily = New-Object System.Windows.Media.FontFamily('Microsoft YaHei UI, Segoe UI Variable Text, Segoe UI')
  $mBlk.FontSize = 10.5
  $mBlk.Foreground = $MutedBrush
  $mBlk.Margin = New-Object System.Windows.Thickness(0, 2, 0, 0)
  $mBlk.TextTrimming = [System.Windows.TextTrimming]::CharacterEllipsis
  $script:cardMetaMap[[string]$Task.id] = $mBlk

  [void]$info.Children.Add($tBlk)
  [void]$info.Children.Add($mBlk)
  [void]$row.Children.Add($info)
  [void]$outer.Children.Add($row)

  if ($Task.status -eq 'running' -or $Task.status -eq 'waiting') {
    $track = New-Object System.Windows.Controls.Border
    $track.Height = 3.5
    $track.CornerRadius = New-Object System.Windows.CornerRadius(2)
    $track.Background = $trackBgBrush
    $track.Margin = New-Object System.Windows.Thickness(0, 8, 0, 0)
    $track.ClipToBounds = $true

    $beam = New-Object System.Windows.Controls.Border
    $beam.Height = 3.5
    $beam.Width = 145
    $beam.CornerRadius = New-Object System.Windows.CornerRadius(2)
    $beam.HorizontalAlignment = [System.Windows.HorizontalAlignment]::Left

    $grad = New-Object System.Windows.Media.LinearGradientBrush
    $grad.StartPoint = New-Object System.Windows.Point(0, 0.5)
    $grad.EndPoint = New-Object System.Windows.Point(1, 0.5)
    $transCol = [System.Windows.Media.Color]::FromArgb(0, $AccentCol.R, $AccentCol.G, $AccentCol.B)
    [void]$grad.GradientStops.Add((New-Object System.Windows.Media.GradientStop($transCol, 0.0)))
    [void]$grad.GradientStops.Add((New-Object System.Windows.Media.GradientStop($AccentCol, 0.25)))
    [void]$grad.GradientStops.Add((New-Object System.Windows.Media.GradientStop($AccentCol, 0.75)))
    [void]$grad.GradientStops.Add((New-Object System.Windows.Media.GradientStop($transCol, 1.0)))
    $grad.Freeze()
    $beam.Background = $grad

    $tt = New-Object System.Windows.Media.TranslateTransform(-145, 0)
    $beam.RenderTransform = $tt
    $flowAnim = New-Object System.Windows.Media.Animation.DoubleAnimation(-145.0, 340.0, (New-Object System.Windows.Duration([TimeSpan]::FromMilliseconds(1800))))
    $flowAnim.RepeatBehavior = [System.Windows.Media.Animation.RepeatBehavior]::Forever
    $tt.BeginAnimation([System.Windows.Media.TranslateTransform]::XProperty, $flowAnim)

    $track.Child = $beam
    [void]$outer.Children.Add($track)
  }

  $card.Child = $outer
  $jumpId = [string]$Task.id
  $jumpTitle = [string]$Task.title
  $card.Add_MouseLeftButtonUp({
    Set-ExpandedState $false
    Set-IslandVisible $false $true
    Notify-BridgeJump $jumpId $jumpTitle
    Focus-AntigravityWindow
  }.GetNewClosure())
  return $card
}

$mainPill.Add_MouseEnter({
  $script:isHovering = $true
  Update-IslandUI
})
$mainPill.Add_MouseLeave({
  $script:isHovering = $false
  Update-IslandUI
})

$script:activeTaskId = ''
$script:activeTaskTitle = ''

$topBar.Add_MouseLeftButtonDown({
  param($s, $e)
  if ($e.ClickCount -ge 2) {
    Set-ExpandedState $false
    Set-IslandVisible $false $true
    if ($script:activeTaskId -or $script:activeTaskTitle) {
      Notify-BridgeJump $script:activeTaskId $script:activeTaskTitle
    }
    Focus-AntigravityWindow
  } else {
    # Do NOT call Update-IslandUI synchronously here (avoids Win32 polling & double card checks on frame 0)
    Set-ExpandedState (-not $script:isExpanded)
  }
})

$satBubble.Add_MouseLeftButtonUp({
  $script:carouselIdx++
  Trigger-TactilePop
  Update-IslandUI
})

function Update-ExpandedCards {
  $st = $script:lastState
  if (-not $st) { return $false }
  $tasks = @()
  if ($st.tasks) { $tasks = @($st.tasks) }
  $waiting = @($tasks | Where-Object { $_.status -eq 'waiting' })
  $running = @($tasks | Where-Object { $_.status -eq 'running' })
  $blocked = @($tasks | Where-Object { $_.status -eq 'blocked' })
  $done    = @($tasks | Where-Object { $_.status -eq 'done' })
  $ordered = @($waiting + $running + $blocked + $done)

  $baseBg = ConvertTo-WpfColor ($st.theme.bg) '#ECF0E6'
  $fgCol  = ConvertTo-WpfColor ($st.theme.fg) '#1D2822'
  $priCol = ConvertTo-WpfColor ($st.theme.primary) '#3D7A5A'
  $mutedCol = ConvertTo-WpfColor ($st.theme.muted) '#617469'
  $fgBrush    = New-Object System.Windows.Media.SolidColorBrush $fgCol; $fgBrush.Freeze()
  $mutedBrush = New-Object System.Windows.Media.SolidColorBrush $mutedCol; $mutedBrush.Freeze()

  $nowMs = [DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds()
  $isZh = ($st.locale -eq 'zh')
  $zhRunLbl = ([string]([char]0x8FD0) + [char]0x884C + [char]0x4E2D)
  $zhWaitLbl = ([string]([char]0x7B49) + [char]0x5F85 + [char]0x786E + [char]0x8BA4)
  $zhBlockLbl = ([string]([char]0x5DF2) + [char]0x963B + [char]0x65AD)
  $zhDoneLbl = ([string]([char]0x521A) + [char]0x5B8C + [char]0x6210)
  $zhEmpty = ([string]([char]0x5F53) + [char]0x524D + [char]0x6CA1 + [char]0x6709 + [char]0x6B63 + [char]0x5728 + [char]0x8FD0 + [char]0x884C + [char]0x7684 + [char]0x540E + [char]0x53F0 + [char]0x4EFB + [char]0x52A1 + [char]0x3002)
  $runWord = if ($isZh) { $zhRunLbl } else { 'Running' }
  $dotSep  = ' ' + [char]0x00B7 + ' '

  $taskSig = ($ordered | ForEach-Object { ([string]$_.id) + ':' + ([string]$_.status) }) -join '|'
  if ($ordered.Count -eq 0) { $taskSig = '__empty__' }
  $sig = $taskSig + '@' + $baseBg.ToString() + '@' + $priCol.ToString()
  if ($sig -ne $script:lastCardSig) {
    $script:lastCardSig = $sig
    $script:cardTitleMap = @{}
    $script:cardMetaMap = @{}
    $cardList.Children.Clear()
    if ($ordered.Count -eq 0) {
      $emptyBlk = New-Object System.Windows.Controls.TextBlock
      $emptyBlk.Text = if ($isZh) { $zhEmpty } else { 'No background tasks running.' }
      $emptyBlk.FontFamily = New-Object System.Windows.Media.FontFamily('Microsoft YaHei UI, Segoe UI')
      $emptyBlk.FontSize = 11.5
      $emptyBlk.Foreground = $mutedBrush
      $emptyBlk.HorizontalAlignment = [System.Windows.HorizontalAlignment]::Center
      $emptyBlk.Margin = New-Object System.Windows.Thickness(0, 10, 0, 10)
      [void]$cardList.Children.Add($emptyBlk)
    } else {
      $bgLuma = (0.299 * $baseBg.R) + (0.587 * $baseBg.G) + (0.114 * $baseBg.B)
      $isDarkBg = ($bgLuma -lt 115)
      $cardBgCol = if ($isDarkBg) { Blend-Color $baseBg ([System.Windows.Media.Colors]::White) 0.08 228 } else { Blend-Color $baseBg ([System.Windows.Media.Colors]::White) 0.42 232 }
      $cardHoverCol = if ($isDarkBg) { Blend-Color $baseBg $priCol 0.18 240 } else { Blend-Color $baseBg $priCol 0.12 245 }
      $cardBgBrush = New-Object System.Windows.Media.SolidColorBrush $cardBgCol; $cardBgBrush.Freeze()
      $cardHoverBgBrush = New-Object System.Windows.Media.SolidColorBrush $cardHoverCol; $cardHoverBgBrush.Freeze()
      $cardBorderBrush = New-Object System.Windows.Media.SolidColorBrush ([System.Windows.Media.Color]::FromArgb(55, $priCol.R, $priCol.G, $priCol.B)); $cardBorderBrush.Freeze()
      $cardHoverBorderBrush = New-Object System.Windows.Media.SolidColorBrush ([System.Windows.Media.Color]::FromArgb(120, $priCol.R, $priCol.G, $priCol.B)); $cardHoverBorderBrush.Freeze()
      foreach ($item in $ordered) {
        $cAccent = $priCol
        $meta = ''
        if ($item.status -eq 'waiting') {
          $cAccent = [System.Windows.Media.Color]::FromRgb(217, 147, 11)
          $meta = if ($isZh) { $zhWaitLbl } else { 'Needs Approval' }
        } elseif ($item.status -eq 'running') {
          $meta = $runWord + $dotSep + (Format-Elapsed ($nowMs - [int64]$item.startedAt))
        } elseif ($item.status -eq 'blocked') {
          $cAccent = [System.Windows.Media.Color]::FromRgb(220, 76, 70)
          $meta = if ($isZh) { $zhBlockLbl } else { 'Blocked' }
        } else {
          $cAccent = [System.Windows.Media.Color]::FromRgb(88, 152, 63)
          $meta = if ($isZh) { $zhDoneLbl } else { 'Completed' }
        }
        if ($item.subtext) { $meta = $meta + $dotSep + [string]$item.subtext }
        $c = New-TaskCard $item $isZh $cardBgBrush $cardHoverBgBrush $cardBorderBrush $cardHoverBorderBrush $fgBrush $mutedBrush $cAccent $meta
        [void]$cardList.Children.Add($c)
      }
    }
    $expandBody.Measure((New-Object System.Windows.Size(370, 1000)))
    $script:cachedExpandH = [Math]::Max(56.0, [Math]::Min(260.0, [Math]::Ceiling($expandBody.DesiredSize.Height)))
    if ($script:isExpanded) {
      Animate-Double $expandClip ([System.Windows.FrameworkElement]::HeightProperty) $script:cachedExpandH 420 'Back' 0.20
    }
    return $true
  } else {
    foreach ($item in $ordered) {
      $tid = [string]$item.id
      if ($script:cardTitleMap.ContainsKey($tid)) {
        $script:cardTitleMap[$tid].Text = [string]$item.title
      }
      if ($item.status -eq 'running' -and $script:cardMetaMap.ContainsKey($tid)) {
        $meta = $runWord + $dotSep + (Format-Elapsed ($nowMs - [int64]$item.startedAt))
        if ($item.subtext) { $meta = $meta + $dotSep + [string]$item.subtext }
        $script:cardMetaMap[$tid].Text = $meta
      }
    }
    return $false
  }
}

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

  $agyVisible = Test-AntigravityVisibleOnScreen
  $tasks = @()
  if ($st.tasks) { $tasks = @($st.tasks) }

  $waiting = @($tasks | Where-Object { $_.status -eq 'waiting' })
  $running = @($tasks | Where-Object { $_.status -eq 'running' })
  $blocked = @($tasks | Where-Object { $_.status -eq 'blocked' })
  $done    = @($tasks | Where-Object { $_.status -eq 'done' })
  $active  = @($waiting + $running)
  $ordered = @($waiting + $running + $blocked + $done)

  $shouldShow = $false
  $instantRelay = $false
  if ($mode -eq 'always') {
    $shouldShow = $true
  } elseif ($mode -eq 'background') {
    # Win32 foreground/occlusion check is authoritative: never show Desktop Island over a visible Antigravity window
    if ($agyVisible) {
      $shouldShow = $false
    } else {
      $shouldShow = $true
      $instantRelay = ($st.windowHidden -eq $true)
    }
  }

  if (-not $shouldShow) {
    Set-IslandVisible $false $agyVisible
    return
  }

  $baseBg = ConvertTo-WpfColor ($st.theme.bg) '#ECF0E6'
  $fgCol  = ConvertTo-WpfColor ($st.theme.fg) '#1D2822'
  $priCol = ConvertTo-WpfColor ($st.theme.primary) '#3D7A5A'
  $mutedCol = ConvertTo-WpfColor ($st.theme.muted) '#617469'
  $pillBgCol = Blend-Color $baseBg $priCol 0.06 252

  $accentCol = $priCol
  $nowMs = [DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds()
  $isZh = ($st.locale -eq 'zh')

  $zhWait = ([string]([char]0x5F85) + [char]0x786E + [char]0x8BA4 + ' ' + [char]0x00B7 + ' ')
  $zhBlock = ([string]([char]0x4EFB) + [char]0x52A1 + [char]0x53D7 + [char]0x963B + ' ' + [char]0x00B7 + ' ')
  $zhDone = ([string]([char]0x5DF2) + [char]0x5B8C + [char]0x6210 + ' ' + [char]0x00B7 + ' ')
  $zhIdle = ([string]([char]0x7A7A) + [char]0x95F2)
  $zhRunLbl = ([string]([char]0x8FD0) + [char]0x884C + [char]0x4E2D)
  $zhWaitLbl = ([string]([char]0x7B49) + [char]0x5F85 + [char]0x786E + [char]0x8BA4)
  $zhBlockLbl = ([string]([char]0x5DF2) + [char]0x963B + [char]0x65AD)
  $zhDoneLbl = ([string]([char]0x521A) + [char]0x5B8C + [char]0x6210)
  $zhEmpty = ([string]([char]0x5F53) + [char]0x524D + [char]0x6CA1 + [char]0x6709 + [char]0x6B63 + [char]0x5728 + [char]0x8FD0 + [char]0x884C + [char]0x7684 + [char]0x540E + [char]0x53F0 + [char]0x4EFB + [char]0x52A1 + [char]0x3002)

  $wavePanel.Visibility = [System.Windows.Visibility]::Collapsed
  $idleDot.Visibility   = [System.Windows.Visibility]::Collapsed
  $globeIcon.Visibility = [System.Windows.Visibility]::Collapsed
  $termIcon.Visibility  = [System.Windows.Visibility]::Collapsed
  $alertIcon.Visibility = [System.Windows.Visibility]::Collapsed
  $checkIcon.Visibility = [System.Windows.Visibility]::Collapsed
  $countBadge.Visibility = [System.Windows.Visibility]::Collapsed

  $desiredWidth = if ($script:isHovering) { 104.0 } else { 88.0 }
  $nextTitle = ''
  $leadKind = 'idle'

  if ($active.Count -gt 0) {
    $idx = $script:carouselIdx % $active.Count
    $cur = $active[$idx]
    $script:activeTaskId = [string]$cur.id
    $script:activeTaskTitle = [string]$cur.title
    $leadKind = Get-TaskGlyphKind ([string]$cur.status) ([string]$cur.title) ([string]$cur.subtext)
    if ($cur.status -eq 'waiting') {
      $accentCol = [System.Windows.Media.Color]::FromRgb(217, 147, 11)
      $prefix = if ($isZh) { $zhWait } else { 'Needs Approval - ' }
      $nextTitle = $prefix + [string]$cur.title
      $desiredWidth = 324.0
    } else {
      $nextTitle = [string]$cur.title
      $desiredWidth = 292.0
    }
    if ($active.Count -gt 1) {
      $countBadgeText.Text = ('{0}/{1}' -f ($idx + 1), $active.Count)
      $countBadge.Visibility = [System.Windows.Visibility]::Visible
    }
    $elapsed = $nowMs - [int64]$cur.startedAt
    $timerText.Text = Format-Elapsed $elapsed
    $timerText.Visibility = [System.Windows.Visibility]::Visible
  } elseif ($blocked.Count -gt 0) {
    $accentCol = [System.Windows.Media.Color]::FromRgb(220, 76, 70)
    $leadKind = 'alert'
    $prefix = if ($isZh) { $zhBlock } else { 'Task Blocked - ' }
    $nextTitle = $prefix + [string]$blocked[0].title
    $timerText.Text = ''
    $timerText.Visibility = [System.Windows.Visibility]::Collapsed
    $desiredWidth = 316.0
  } elseif ($done.Count -gt 0) {
    $accentCol = [System.Windows.Media.Color]::FromRgb(88, 152, 63)
    $leadKind = 'check'
    $prefix = if ($isZh) { $zhDone } else { 'Done - ' }
    $nextTitle = $prefix + [string]$done[0].title
    $timerText.Text = ''
    $timerText.Visibility = [System.Windows.Visibility]::Collapsed
    $desiredWidth = 256.0
  } else {
    $accentCol = $mutedCol
    $leadKind = 'idle'
    $nextTitle = if ($isZh) { $zhIdle } else { 'Idle' }
    $timerText.Text = ''
    $timerText.Visibility = [System.Windows.Visibility]::Collapsed
  }

  if ($leadKind -eq 'wave') { $wavePanel.Visibility = [System.Windows.Visibility]::Visible }
  elseif ($leadKind -eq 'globe') { $globeIcon.Visibility = [System.Windows.Visibility]::Visible }
  elseif ($leadKind -eq 'terminal') { $termIcon.Visibility = [System.Windows.Visibility]::Visible }
  elseif ($leadKind -eq 'alert') { $alertIcon.Visibility = [System.Windows.Visibility]::Visible }
  elseif ($leadKind -eq 'check') { $checkIcon.Visibility = [System.Windows.Visibility]::Visible }
  else { $idleDot.Visibility = [System.Windows.Visibility]::Visible }

  # Apple vertical ticker swap animation whenever title changes
  if ($nextTitle -ne $script:lastTitleStr) {
    $script:lastTitleStr = $nextTitle
    $titleText.Text = $nextTitle
    $titleSlide.Y = 7
    Animate-Double $titleSlide ([System.Windows.Media.TranslateTransform]::YProperty) 0.0 340 'Back' 0.25
    $opT = New-Object System.Windows.Media.Animation.DoubleAnimation(0.0, 1.0, (New-Object System.Windows.Duration([TimeSpan]::FromMilliseconds(260))))
    $titleText.BeginAnimation([System.Windows.UIElement]::OpacityProperty, $opT)
  }

  $script:collapsedTargetWidth = $desiredWidth
  if ($script:isExpanded) {
    $desiredWidth = 372.0
  }
  Animate-PillWidth $desiredWidth

  $themeSig = ('{0}|{1}|{2}|{3}|{4}' -f $pillBgCol.ToString(), $accentCol.ToString(), $fgCol.ToString(), $mutedCol.ToString(), $leadKind)
  if ($themeSig -ne $script:lastThemeSig) {
    $script:lastThemeSig = $themeSig
    $pillBrush   = New-Object System.Windows.Media.SolidColorBrush $pillBgCol; $pillBrush.Freeze()
    $borderBrush = New-Object System.Windows.Media.SolidColorBrush ([System.Windows.Media.Color]::FromArgb(135, $accentCol.R, $accentCol.G, $accentCol.B)); $borderBrush.Freeze()
    $badgeBg     = New-Object System.Windows.Media.SolidColorBrush ([System.Windows.Media.Color]::FromArgb(36, $accentCol.R, $accentCol.G, $accentCol.B)); $badgeBg.Freeze()
    $accentBrush = New-Object System.Windows.Media.SolidColorBrush $accentCol; $accentBrush.Freeze()
    $fgBrush     = New-Object System.Windows.Media.SolidColorBrush $fgCol; $fgBrush.Freeze()
    $mutedBrush  = New-Object System.Windows.Media.SolidColorBrush $mutedCol; $mutedBrush.Freeze()

    $mainPill.Background = $pillBrush
    $mainPill.BorderBrush = $borderBrush
    $leadBadge.Background = if ($leadKind -ne 'idle') { $badgeBg } else { [System.Windows.Media.Brushes]::Transparent }
    $wave1.Background = $accentBrush
    $wave2.Background = $accentBrush
    $wave3.Background = $accentBrush
    $idleDot.Fill = $mutedBrush
    $globeIcon.Stroke = $accentBrush
    $termIcon.Stroke = $accentBrush
    $alertIcon.Stroke = $accentBrush
    $checkIcon.Stroke = $accentBrush
    $countBadge.Background = $badgeBg
    $countBadgeText.Foreground = $accentBrush
    $titleText.Foreground = if ($leadKind -eq 'idle') { $mutedBrush } else { $fgBrush }
    $timerText.Foreground = $accentBrush

    $satBubble.Background = $pillBrush
    $satBubble.BorderBrush = $borderBrush
    $satText.Foreground = $accentBrush
  }
  if ((-not $script:isExpanded) -and ($active.Count -ge 2)) {
    $satText.Text = '+' + ($active.Count - 1)
    Set-SatelliteVisible $true
  } else {
    Set-SatelliteVisible $false
  }

  # Pre-warm & keep cards synced even while collapsed (at Background priority)
  # so clicking after a long idle period NEVER builds WPF controls on the click frame!
  [void](Update-ExpandedCards)

  Set-IslandVisible $true $instantRelay
}

# Map transparent layered HWND ONCE at startup (DockPanelRoot starts Opacity=0 & click-through)
Anchor-PrimaryMonitor
$window.Show()
$helperInit = New-Object System.Windows.Interop.WindowInteropHelper($window)
$script:hwnd = $helperInit.Handle
[void][MavityWin32]::ShowWindow($script:hwnd, 4) # SW_SHOWNOACTIVATE
[void][MavityWin32]::SetWindowPos(
  $script:hwnd,
  [MavityWin32]::HWND_TOPMOST,
  0, 0, 0, 0,
  ([MavityWin32]::SWP_NOMOVE -bor [MavityWin32]::SWP_NOSIZE -bor [MavityWin32]::SWP_NOACTIVATE -bor [MavityWin32]::SWP_SHOWWINDOW)
)

$uiTimer = New-Object System.Windows.Threading.DispatcherTimer([System.Windows.Threading.DispatcherPriority]::Background)
$uiTimer.Interval = [TimeSpan]::FromMilliseconds(260)
$uiTimer.Add_Tick({
  if ([DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds() -lt $script:animBusyUntil) { return }
  Update-IslandUI
})

$webClient.Add_DownloadStringCompleted({
  param($sender, $e)
  $script:pollInFlight = $false
  if ($e.Error -or $e.Cancelled) {
    $script:failCount++
    if ($script:failCount -ge 16) {
      $pollTimer.Stop()
      $uiTimer.Stop()
      $window.Close()
      $app.Shutdown()
    }
    return
  }
  try {
    $script:lastState = ($e.Result | ConvertFrom-Json)
    $script:failCount = 0
  } catch {}
})

$pollTimer = New-Object System.Windows.Threading.DispatcherTimer([System.Windows.Threading.DispatcherPriority]::Background)
$pollTimer.Interval = [TimeSpan]::FromMilliseconds(950)
$pollTimer.Add_Tick({
  if ($script:pollInFlight) { return }
  if ([DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds() -lt $script:animBusyUntil) { return }
  try {
    $script:pollInFlight = $true
    $webClient.DownloadStringAsync([Uri]"http://127.0.0.1:$BridgePort/api/island/state")
  } catch {
    $script:pollInFlight = $false
  }
})

$rotTimer = New-Object System.Windows.Threading.DispatcherTimer
$rotTimer.Interval = [TimeSpan]::FromMilliseconds(3500)
$rotTimer.Add_Tick({
  if (-not $script:isExpanded) {
    $script:carouselIdx++
  }
})

$window.Add_Closed({
  try { $mutex.ReleaseMutex() } catch {}
  try { $mutex.Dispose() } catch {}
})

$pollTimer.Start()
$uiTimer.Start()
$rotTimer.Start()
[void]$app.Run()
