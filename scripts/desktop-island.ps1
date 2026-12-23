# Mavity - Desktop Dynamic Island (60fps Fixed-Canvas Spring WPF Edition)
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

# Fixed 460x380 transparent canvas: alpha=0 pixels are 100% click-through in Windows DWM,
# while allowing true 60fps symmetric center-outward spring animations with ZERO HWND resize jitter!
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
                Margin="0,8,0,0"
                RenderTransformOrigin="0.5,0">
      <StackPanel.RenderTransform>
        <TransformGroup>
          <ScaleTransform x:Name="DockScale" ScaleX="1" ScaleY="1"/>
          <TranslateTransform x:Name="DockSlide" Y="0"/>
        </TransformGroup>
      </StackPanel.RenderTransform>

      <Border x:Name="MainPill"
              Width="292"
              CornerRadius="17"
              BorderThickness="1"
              Background="#F4ECF0E6"
              BorderBrush="#883D7A5A"
              ClipToBounds="True">
        <Border.Effect>
          <DropShadowEffect BlurRadius="22" ShadowDepth="5" Direction="270" Opacity="0.18" Color="#000000"/>
        </Border.Effect>
        <StackPanel>
          <!-- Top Compact Pill Bar -->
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
                         VerticalAlignment="Center"/>
            </DockPanel>
          </Grid>

          <!-- Smoothly Animated Spring Expandable Body (MaxHeight 0 <-> 280 + Opacity + Slide) -->
          <Border x:Name="ExpandClip" MaxHeight="0" ClipToBounds="True">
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

      <!-- Perfect-Circle 34x34 Detached Satellite Bubble -->
      <Border x:Name="SatBubble"
              Height="34"
              Width="34"
              CornerRadius="17"
              BorderThickness="1"
              Background="#F4ECF0E6"
              BorderBrush="#883D7A5A"
              Margin="8,0,0,0"
              VerticalAlignment="Top"
              Visibility="Collapsed"
              Cursor="Hand">
        <Border.Effect>
          <DropShadowEffect BlurRadius="18" ShadowDepth="4" Direction="270" Opacity="0.16" Color="#000000"/>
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
$alertIcon      = $window.FindName('AlertIcon')
$checkIcon      = $window.FindName('CheckIcon')
$countBadge     = $window.FindName('CountBadge')
$countBadgeText = $window.FindName('CountBadgeText')
$titleText      = $window.FindName('TitleText')
$timerText      = $window.FindName('TimerText')
$expandClip     = $window.FindName('ExpandClip')
$expandBody     = $window.FindName('ExpandBody')
$expandSlide    = $window.FindName('ExpandSlide')
$cardList       = $window.FindName('CardList')
$satBubble      = $window.FindName('SatBubble')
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
$script:isExpanded = $false
$script:carouselIdx = 0
$script:targetWidth = 292.0
$script:hwnd = [IntPtr]::Zero
$script:lastCardSig = ''
$script:cardTitleMap = @{}
$script:cardMetaMap = @{}

function Anchor-PrimaryMonitor {
  try {
    $wa = [System.Windows.SystemParameters]::WorkArea
    $window.Left = [Math]::Round($wa.Left + ($wa.Width - $window.Width) / 2)
    $window.Top = [Math]::Round($wa.Top)
  } catch {}
}

function Animate-Double {
  param($Target, $Prop, [double]$To, [int]$Ms, [string]$EaseType = 'Back', [double]$Amp = 0.28)
  $anim = New-Object System.Windows.Media.Animation.DoubleAnimation
  $anim.To = $To
  $anim.Duration = New-Object System.Windows.Duration([TimeSpan]::FromMilliseconds($Ms))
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

function Trigger-TactilePop {
  $aX = New-Object System.Windows.Media.Animation.DoubleAnimation(0.965, 1.0, (New-Object System.Windows.Duration([TimeSpan]::FromMilliseconds(360))))
  $aY = New-Object System.Windows.Media.Animation.DoubleAnimation(0.965, 1.0, (New-Object System.Windows.Duration([TimeSpan]::FromMilliseconds(360))))
  $ease = New-Object System.Windows.Media.Animation.BackEase
  $ease.EasingMode = [System.Windows.Media.Animation.EasingMode]::EaseOut
  $ease.Amplitude = 0.4
  $aX.EasingFunction = $ease
  $aY.EasingFunction = $ease
  $dockScale.BeginAnimation([System.Windows.Media.ScaleTransform]::ScaleXProperty, $aX)
  $dockScale.BeginAnimation([System.Windows.Media.ScaleTransform]::ScaleYProperty, $aY)
}

function Animate-PillWidth {
  param([double]$NewWidth)
  if ([Math]::Abs($script:targetWidth - $NewWidth) -lt 1.0) { return }
  $script:targetWidth = $NewWidth
  Animate-Double $mainPill ([System.Windows.FrameworkElement]::WidthProperty) $NewWidth 620 'Back' 0.30
}

function Set-ExpandedState {
  param([bool]$Expand)
  $script:isExpanded = $Expand
  Trigger-TactilePop
  if ($Expand) {
    $mainPill.CornerRadius = New-Object System.Windows.CornerRadius(26)
    Animate-Double $topBar ([System.Windows.FrameworkElement]::HeightProperty) 42 420 'Cubic'
    Animate-PillWidth 372
    Animate-Double $expandClip ([System.Windows.FrameworkElement]::MaxHeightProperty) 260 640 'Back' 0.18
    Animate-Double $expandBody ([System.Windows.UIElement]::OpacityProperty) 1.0 380 'Cubic'
    Animate-Double $expandSlide ([System.Windows.Media.TranslateTransform]::YProperty) 0.0 540 'Back' 0.24
  } else {
    $mainPill.CornerRadius = New-Object System.Windows.CornerRadius(17)
    Animate-Double $topBar ([System.Windows.FrameworkElement]::HeightProperty) 34 380 'Cubic'
    Animate-Double $expandClip ([System.Windows.FrameworkElement]::MaxHeightProperty) 0 440 'Cubic'
    Animate-Double $expandBody ([System.Windows.UIElement]::OpacityProperty) 0.0 240 'Cubic'
    Animate-Double $expandSlide ([System.Windows.Media.TranslateTransform]::YProperty) -10.0 340 'Cubic'
  }
}

function Set-IslandVisible {
  param([bool]$Show)
  if ($script:hwnd -eq [IntPtr]::Zero) {
    $helper = New-Object System.Windows.Interop.WindowInteropHelper($window)
    $script:hwnd = $helper.Handle
  }
  if ($Show) {
    Anchor-PrimaryMonitor
    if (-not $script:isShown) {
      $script:isShown = $true
      [void][MavityWin32]::ShowWindow($script:hwnd, 4) # SW_SHOWNOACTIVATE
      [void][MavityWin32]::SetWindowPos(
        $script:hwnd,
        [MavityWin32]::HWND_TOPMOST,
        0, 0, 0, 0,
        ([MavityWin32]::SWP_NOMOVE -bor [MavityWin32]::SWP_NOSIZE -bor [MavityWin32]::SWP_NOACTIVATE -bor [MavityWin32]::SWP_SHOWWINDOW)
      )
      # Silky spring drop-in from top edge
      $dockSlide.Y = -28
      Animate-Double $dockSlide ([System.Windows.Media.TranslateTransform]::YProperty) 0.0 540 'Back' 0.34
      $opAnim = New-Object System.Windows.Media.Animation.DoubleAnimation(0.0, 1.0, (New-Object System.Windows.Duration([TimeSpan]::FromMilliseconds(260))))
      $window.BeginAnimation([System.Windows.UIElement]::OpacityProperty, $opAnim)
    }
  } else {
    if ($script:isShown) {
      $script:isShown = $false
      $script:isExpanded = $false
      $expandClip.BeginAnimation([System.Windows.FrameworkElement]::MaxHeightProperty, $null)
      $expandClip.MaxHeight = 0
      $expandBody.Opacity = 0
      $mainPill.CornerRadius = New-Object System.Windows.CornerRadius(17)
      $topBar.BeginAnimation([System.Windows.FrameworkElement]::HeightProperty, $null)
      $topBar.Height = 34
      [void][MavityWin32]::ShowWindow($script:hwnd, 0) # SW_HIDE
    }
  }
}

function New-TaskCard {
  param($Task, [bool]$IsZh, $CardBg, $CardBorder, $FgBrush, $MutedBrush, $AccentCol, [string]$MetaText)

  $accentBrush = New-Object System.Windows.Media.SolidColorBrush $AccentCol
  $iconBgBrush = New-Object System.Windows.Media.SolidColorBrush ([System.Windows.Media.Color]::FromArgb(36, $AccentCol.R, $AccentCol.G, $AccentCol.B))
  $trackBgBrush = New-Object System.Windows.Media.SolidColorBrush ([System.Windows.Media.Color]::FromArgb(34, $AccentCol.R, $AccentCol.G, $AccentCol.B))

  $card = New-Object System.Windows.Controls.Border
  $card.CornerRadius = New-Object System.Windows.CornerRadius(14)
  $card.BorderThickness = New-Object System.Windows.Thickness(1)
  $card.Background = $CardBg
  $card.BorderBrush = $CardBorder
  $card.Padding = New-Object System.Windows.Thickness(10, 9, 10, 9)
  $card.Margin = New-Object System.Windows.Thickness(0, 0, 0, 6)
  $card.Cursor = [System.Windows.Input.Cursors]::Hand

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

  if ($Task.status -eq 'running') {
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
    $dot = New-Object System.Windows.Shapes.Ellipse
    $dot.Width = 8
    $dot.Height = 8
    $dot.Fill = $accentBrush
    $iconWrap.Child = $dot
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
  $card.Add_MouseLeftButtonUp({
    Set-ExpandedState $false
    Focus-AntigravityWindow
  })
  return $card
}

$topBar.Add_MouseLeftButtonDown({
  param($s, $e)
  if ($e.ClickCount -ge 2) {
    Set-ExpandedState $false
    Focus-AntigravityWindow
  } else {
    Set-ExpandedState (-not $script:isExpanded)
    Update-IslandUI
  }
})

$satBubble.Add_MouseLeftButtonUp({
  $script:carouselIdx++
  Trigger-TactilePop
  Update-IslandUI
})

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
  $ordered = @($waiting + $running + $blocked + $done)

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

  $baseBg = ConvertTo-WpfColor ($st.theme.bg) '#ECF0E6'
  $fgCol  = ConvertTo-WpfColor ($st.theme.fg) '#1D2822'
  $priCol = ConvertTo-WpfColor ($st.theme.primary) '#3D7A5A'
  $mutedCol = ConvertTo-WpfColor ($st.theme.muted) '#617469'
  $pillBgCol = Blend-Color $baseBg $priCol 0.06 244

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
  $alertIcon.Visibility = [System.Windows.Visibility]::Collapsed
  $checkIcon.Visibility = [System.Windows.Visibility]::Collapsed
  $countBadge.Visibility = [System.Windows.Visibility]::Collapsed

  $desiredWidth = 92.0

  if ($active.Count -gt 0) {
    $idx = $script:carouselIdx % $active.Count
    $cur = $active[$idx]
    if ($cur.status -eq 'waiting') {
      $accentCol = [System.Windows.Media.Color]::FromRgb(217, 147, 11)
      $alertIcon.Visibility = [System.Windows.Visibility]::Visible
      $prefix = if ($isZh) { $zhWait } else { 'Needs Approval - ' }
      $titleText.Text = $prefix + [string]$cur.title
      $desiredWidth = 324.0
    } else {
      $wavePanel.Visibility = [System.Windows.Visibility]::Visible
      $titleText.Text = [string]$cur.title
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
    $alertIcon.Visibility = [System.Windows.Visibility]::Visible
    $prefix = if ($isZh) { $zhBlock } else { 'Task Blocked - ' }
    $titleText.Text = $prefix + [string]$blocked[0].title
    $timerText.Text = ''
    $timerText.Visibility = [System.Windows.Visibility]::Collapsed
    $desiredWidth = 316.0
  } elseif ($done.Count -gt 0) {
    $accentCol = [System.Windows.Media.Color]::FromRgb(88, 152, 63)
    $checkIcon.Visibility = [System.Windows.Visibility]::Visible
    $prefix = if ($isZh) { $zhDone } else { 'Done - ' }
    $titleText.Text = $prefix + [string]$done[0].title
    $timerText.Text = ''
    $timerText.Visibility = [System.Windows.Visibility]::Collapsed
    $desiredWidth = 256.0
  } else {
    $accentCol = $mutedCol
    $idleDot.Visibility = [System.Windows.Visibility]::Visible
    $titleText.Text = if ($isZh) { $zhIdle } else { 'Idle' }
    $timerText.Text = ''
    $timerText.Visibility = [System.Windows.Visibility]::Collapsed
    $desiredWidth = 92.0
  }

  if ($script:isExpanded) {
    $desiredWidth = 372.0
  }
  Animate-PillWidth $desiredWidth

  $pillBrush   = New-Object System.Windows.Media.SolidColorBrush $pillBgCol
  $borderBrush = New-Object System.Windows.Media.SolidColorBrush ([System.Windows.Media.Color]::FromArgb(135, $accentCol.R, $accentCol.G, $accentCol.B))
  $badgeBg     = New-Object System.Windows.Media.SolidColorBrush ([System.Windows.Media.Color]::FromArgb(36, $accentCol.R, $accentCol.G, $accentCol.B))
  $accentBrush = New-Object System.Windows.Media.SolidColorBrush $accentCol
  $fgBrush     = New-Object System.Windows.Media.SolidColorBrush $fgCol
  $mutedBrush  = New-Object System.Windows.Media.SolidColorBrush $mutedCol

  $mainPill.Background = $pillBrush
  $mainPill.BorderBrush = $borderBrush
  $leadBadge.Background = if ($active.Count -gt 0 -or $blocked.Count -gt 0 -or $done.Count -gt 0) { $badgeBg } else { [System.Windows.Media.Brushes]::Transparent }
  $wave1.Background = $accentBrush
  $wave2.Background = $accentBrush
  $wave3.Background = $accentBrush
  $idleDot.Fill = $mutedBrush
  $alertIcon.Stroke = $accentBrush
  $checkIcon.Stroke = $accentBrush
  $countBadge.Background = $badgeBg
  $countBadgeText.Foreground = $accentBrush
  $titleText.Foreground = if ($active.Count -eq 0 -and $blocked.Count -eq 0 -and $done.Count -eq 0) { $mutedBrush } else { $fgBrush }
  $timerText.Foreground = $accentBrush

  if ((-not $script:isExpanded) -and ($active.Count -ge 2)) {
    $satText.Text = '+' + ($active.Count - 1)
    $satBubble.Background = $pillBrush
    $satBubble.BorderBrush = $borderBrush
    $satText.Foreground = $accentBrush
    $satBubble.Visibility = [System.Windows.Visibility]::Visible
  } else {
    $satBubble.Visibility = [System.Windows.Visibility]::Collapsed
  }

  # Keep cards synced (in-place title & timer updates so progress bar never resets)
  if ($script:isExpanded) {
    $sig = ($ordered | ForEach-Object { ([string]$_.id) + ':' + ([string]$_.status) }) -join '|'
    if ($ordered.Count -eq 0) { $sig = '__empty__' }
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
        $cardBgBrush = New-Object System.Windows.Media.SolidColorBrush (Blend-Color $baseBg ([System.Windows.Media.Colors]::White) 0.42 230)
        $cardBorderBrush = New-Object System.Windows.Media.SolidColorBrush ([System.Windows.Media.Color]::FromArgb(55, $priCol.R, $priCol.G, $priCol.B))
        foreach ($item in $ordered) {
          $cAccent = $priCol
          $meta = ''
          if ($item.status -eq 'waiting') {
            $cAccent = [System.Windows.Media.Color]::FromRgb(217, 147, 11)
            $meta = if ($isZh) { $zhWaitLbl } else { 'Needs Approval' }
          } elseif ($item.status -eq 'running') {
            $meta = (if ($isZh) { $zhRunLbl } else { 'Running' }) + ' ' + [char]0x00B7 + ' ' + (Format-Elapsed ($nowMs - [int64]$item.startedAt))
          } elseif ($item.status -eq 'blocked') {
            $cAccent = [System.Windows.Media.Color]::FromRgb(220, 76, 70)
            $meta = if ($isZh) { $zhBlockLbl } else { 'Blocked' }
          } else {
            $cAccent = [System.Windows.Media.Color]::FromRgb(88, 152, 63)
            $meta = if ($isZh) { $zhDoneLbl } else { 'Completed' }
          }
          if ($item.subtext) { $meta = $meta + ' ' + [char]0x00B7 + ' ' + [string]$item.subtext }
          $c = New-TaskCard $item $isZh $cardBgBrush $cardBorderBrush $fgBrush $mutedBrush $cAccent $meta
          [void]$cardList.Children.Add($c)
        }
      }
    } else {
      foreach ($item in $ordered) {
        $tid = [string]$item.id
        if ($script:cardTitleMap.ContainsKey($tid)) {
          $script:cardTitleMap[$tid].Text = [string]$item.title
        }
        if ($item.status -eq 'running' -and $script:cardMetaMap.ContainsKey($tid)) {
          $meta = (if ($isZh) { $zhRunLbl } else { 'Running' }) + ' ' + [char]0x00B7 + ' ' + (Format-Elapsed ($nowMs - [int64]$item.startedAt))
          if ($item.subtext) { $meta = $meta + ' ' + [char]0x00B7 + ' ' + [string]$item.subtext }
          $script:cardMetaMap[$tid].Text = $meta
        }
      }
    }
  }

  Set-IslandVisible $true
}

# Create HWND cleanly up front, position on Primary Monitor, then hide via SW_HIDE
Anchor-PrimaryMonitor
$window.Show()
$helperInit = New-Object System.Windows.Interop.WindowInteropHelper($window)
$script:hwnd = $helperInit.Handle
[void][MavityWin32]::ShowWindow($script:hwnd, 0)

$uiTimer = New-Object System.Windows.Threading.DispatcherTimer
$uiTimer.Interval = [TimeSpan]::FromMilliseconds(300)
$uiTimer.Add_Tick({ Update-IslandUI })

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
