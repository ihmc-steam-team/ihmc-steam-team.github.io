// YouTube Kiosk with Direct Embed (No YouTube API)
function YouTubeKiosk() {
    // Video settings
    this.playlist = [];
    this.currentVideoIndex = 0;
    this.youtubeIframe = null;
    this.hasUserInteracted = false;
    
    // Image settings  
    this.images = [];
    this.currentImageIndex = 0;
    this.imageTimer = null;
    
    // File paths
    this.playlistUrl = 'playlist.txt';
    this.imagesFolder = 'images/';
    
    // Status
    this.isPlaying = false;

    this.ytPlayer = null;
    this.isPlayerReady = false;
}

// ==================== INITIALIZATION ====================
YouTubeKiosk.prototype.initialize = function() {
    console.log('Initializing Kiosk...');
    this.updateStatus('Starting kiosk...');
    
    var self = this;
    
    // Load playlist first, then images
    this.loadPlaylist().then(function() {
        return self.loadImages();
    }).then(function() {
        // Start all components
        self.setupVideoPlayer();
        self.setupImageSlideshow();
        self.startClock();
        self.updateStatus('Ready: ' + self.playlist.length + ' videos, ' + self.images.length + ' images');
    }).catch(function(error) {
        console.error('Initialization error:', error);
        self.showError('Setup error: ' + error.message);
    });
};

// ==================== PLAYLIST LOADING ====================
YouTubeKiosk.prototype.loadPlaylist = function() {
    var self = this;
    
    return new Promise(function(resolve, reject) {
        var xhr = new XMLHttpRequest();
        xhr.open('GET', self.playlistUrl + '?t=' + Date.now());
        xhr.onload = function() {
            if (xhr.status === 200) {
                self.parsePlaylistWithDuration(xhr.responseText);
                
                if (self.playlist.length === 0) {
                    self.playlist = [
                        { id: 'dQw4w9WgXcQ', title: 'Sample 1', duration: 30 },
                        { id: '9bZkp7q19f0', title: 'Sample 2', duration: 45 }
                    ];
                }
                
                console.log('Loaded ' + self.playlist.length + ' videos with durations');
                self.updateVideoCounter();
                resolve();
            } else {
                reject(new Error('Cannot load playlist.txt'));
            }
        };
        xhr.onerror = reject;
        xhr.send();
    });
};

YouTubeKiosk.prototype.parsePlaylistWithDuration = function(text) {
    this.playlist = [];
    var lines = text.split('\n');
    
    for (var i = 0; i < lines.length; i++) {
        var line = lines[i].trim();
        if (line && !line.startsWith('#')) {
            var parts = line.split('|');
            
            if (parts.length >= 1) {
                var urlOrId = parts[0].trim();
                var videoId = this.extractYouTubeId(urlOrId);
                
                if (videoId) {
                    var videoItem = {
                        id: videoId,
                        title: 'Video ' + (i + 1),
                        duration: 60, // Default 60 seconds
                        originalUrl: urlOrId
                    };
                    
                    // Parse title if provided
                    if (parts.length >= 2 && parts[1].trim()) {
                        videoItem.title = parts[1].trim();
                    }
                    
                    // Parse duration if provided
                    if (parts.length >= 3) {
                        var duration = parseInt(parts[2].trim());
                        if (!isNaN(duration) && duration > 0) {
                            videoItem.duration = duration;
                        }
                    }
                    
                    this.playlist.push(videoItem);
                    console.log('Added video:', videoItem.title, 'Duration:', videoItem.duration + 's');
                }
            }
        }
    }
};

YouTubeKiosk.prototype.extractYouTubeId = function(url) {
    url = url.trim();
    
    // Pattern 1: youtube.com/watch?v=VIDEO_ID
    var match = url.match(/youtube\.com\/watch\?v=([a-zA-Z0-9_-]{11})/);
    if (match && match[1]) return match[1];
    
    // Pattern 2: youtu.be/VIDEO_ID
    match = url.match(/youtu\.be\/([a-zA-Z0-9_-]{11})/);
    if (match && match[1]) return match[1];
    
    // Pattern 3: Just the ID
    match = url.match(/^([a-zA-Z0-9_-]{11})$/);
    if (match && match[1]) return match[1];
    
    return null;
};

// ==================== VIDEO PLAYER (DIRECT EMBED) ====================
YouTubeKiosk.prototype.setupVideoPlayer = function() {
    if (this.playlist.length === 0) {
        console.error('No videos to play');
        this.showError('No videos in playlist');
        return;
    }

    var self = this;
    console.log('Setting up YouTube IFrame Player API');

    this.waitForYouTubeAPI(function() {
        self.createVideoEmbed();
    });

    // Auto-advance videos every 60 seconds
    if (this.videoAdvanceTimer) {
        clearInterval(this.videoAdvanceTimer);
    }

    this.videoAdvanceTimer = setInterval(function() {
        self.nextVideo();
    }, 60000);
};

YouTubeKiosk.prototype.startVideoTimer = function() {
    // Clear any existing timer
    if (this.videoTimer) {
        clearTimeout(this.videoTimer);
    }
    
    if (this.playlist.length === 0) return;
    
    var currentVideo = this.playlist[this.currentVideoIndex];
    
    console.log('Starting timer for "' + currentVideo.title + 
                '" - Duration: ' + currentVideo.duration + ' seconds');
    
    var self = this;
    
    // Set timer based on video duration (add 2 seconds buffer)
    this.videoTimer = setTimeout(function() {
        console.log('Video duration reached, switching to next');
        self.nextVideo();
    }, (currentVideo.duration + 2) * 1000);
    
    // Update countdown display
    
};

YouTubeKiosk.prototype.createVideoEmbed = function() {
    var playerDiv = document.getElementById('player');
    if (!playerDiv) {
        console.error('Player container not found');
        return;
    }

    var currentVideo = this.playlist[this.currentVideoIndex];
    if (!currentVideo) {
        return;
    }

    var self = this;

    // Reuse existing YT.Player instance when ready
    if (this.ytPlayer && this.isPlayerReady && typeof this.ytPlayer.loadVideoById === 'function') {
        this.ytPlayer.loadVideoById(currentVideo.id);
        this.disableCaptions(this.ytPlayer);
        this.updateVideoInfo();
        this.updateVideoCounter();
        this.addUnmuteOverlay();
        console.log('Loaded video via YT.Player:', currentVideo.id);
        return;
    }

    // Create container element inside #player so YT.Player replaces it cleanly
    playerDiv.innerHTML = '<div id="ytPlayerMount"></div>';
    this.isPlayerReady = false;

    var playerVars = {
        autoplay: 1,
        controls: 0,
        rel: 0,
        modestbranding: 1,
        playsinline: 1,
        iv_load_policy: 3,
        disablekb: 1,
        mute: 1,
        cc_load_policy: 0
    };

    if (window.location && window.location.origin && window.location.origin.startsWith('http')) {
        playerVars.origin = window.location.origin;
    }

    this.ytPlayer = new window.YT.Player('ytPlayerMount', {
        width: '100%',
        height: '100%',
        videoId: currentVideo.id,
        playerVars: playerVars,
        events: {
            onReady: function(event) {
                self.isPlayerReady = true;
                self.youtubeIframe = event.target.getIframe ? event.target.getIframe() : null;
                self.disableCaptions(event.target);

                if (typeof event.target.mute === 'function') {
                    event.target.mute();
                }
                if (typeof event.target.playVideo === 'function') {
                    event.target.playVideo();
                }
            },
            onApiChange: function(event) {
                self.disableCaptions(event.target);
            },
            onStateChange: function(event) {
                if (window.YT && event.data === window.YT.PlayerState.PLAYING) {
                    self.isPlaying = true;
                    self.disableCaptions(event.target);
                } else if (window.YT && event.data === window.YT.PlayerState.ENDED) {
                    self.isPlaying = false;
                }
            }
        }
    });

    this.updateVideoInfo();
    this.updateVideoCounter();
    this.addUnmuteOverlay();

    console.log('YT.Player initialized for:', currentVideo.id);
};
YouTubeKiosk.prototype.addUnmuteOverlay = function() {
    var playerDiv = document.getElementById('player');
    if (!playerDiv) return;
    
    // Remove existing overlay
    var oldOverlay = document.getElementById('unmuteOverlay');
    if (oldOverlay) oldOverlay.remove();
    
    // Create new overlay
    var overlay = document.createElement('div');
    overlay.id = 'unmuteOverlay';
    overlay.style.cssText = `
        position: absolute;
        top: 10px;
        right: 10px;
        background: rgba(0,0,0,0);
        color: white;
        padding: 8px 12px;
        border-radius: 5px;
        font-size: 14px;
        cursor: pointer;
        z-index: 50;
        display: flex;
        align-items: center;
        gap: 8px;
    `;

    
    var self = this;

    
    playerDiv.appendChild(overlay);
};

YouTubeKiosk.prototype.unmuteVideo = function() {
    if (this.ytPlayer && typeof this.ytPlayer.unMute === 'function') {
        this.ytPlayer.unMute();
        if (typeof this.ytPlayer.setVolume === 'function') {
            this.ytPlayer.setVolume(100);
        }
        this.hasUserInteracted = true;
        this.updateStatus('Video unmuted');
        console.log('Video unmuted via YT.Player');
        return;
    }

    if (!this.youtubeIframe) return;

    var currentSrc = this.youtubeIframe.src;
    if (currentSrc && currentSrc.includes('mute=1')) {
        this.youtubeIframe.src = currentSrc.replace('mute=1', 'mute=0');
        this.hasUserInteracted = true;
        this.updateStatus('Video unmuted');
        console.log('Video unmuted');
    }
};

YouTubeKiosk.prototype.nextVideo = function() {
    if (this.playlist.length === 0) return;
    
    // Clear old timers
    if (this.videoTimer) {
        clearTimeout(this.videoTimer);
    }
    if (this.countdownInterval) {
        clearInterval(this.countdownInterval);
    }
    
    // Move to next video
    this.currentVideoIndex = (this.currentVideoIndex + 1) % this.playlist.length;
    console.log('Switching to video ' + (this.currentVideoIndex + 1));
    
    // Create new embed and start its timer
    this.createVideoEmbed();
    this.startVideoTimer();
};

YouTubeKiosk.prototype.updateVideoInfo = function() {
    if (this.playlist.length === 0) return;
};

YouTubeKiosk.prototype.updateVideoCounter = function() {
    if (this.playlist.length === 0) return;
    
    var counterElement = document.getElementById('videoCounter');
    if (counterElement) {
        counterElement.textContent = (this.currentVideoIndex + 1) + '/' + this.playlist.length;
    }
};

// ==================== IMAGE SLIDESHOW (ORIGINAL FUNCTIONALITY) ====================
YouTubeKiosk.prototype.loadImages = function() {
    var self = this;
    
    return new Promise(function(resolve) {
        self.images = [];
        var checkIndex = 1;
        var maxImagesToCheck = 20;
        
        function checkNextImage() {
            if (checkIndex > maxImagesToCheck) {
                // All images checked, finish up
                finishLoading();
                return;
            }
            
            // Try JPG version
            var img = new Image();
            var imagePath = self.imagesFolder + checkIndex + '.jpg';
            
            img.onload = function() {
                console.log('Found image:', imagePath);
                self.images.push(imagePath);
                checkIndex++;
                checkNextImage();
            };
            
            img.onerror = function() {
                // JPG failed, try PNG
                var pngImg = new Image();
                var pngPath = self.imagesFolder + checkIndex + '.png';
                
                pngImg.onload = function() {
                    console.log('Found image:', pngPath);
                    self.images.push(pngPath);
                    checkIndex++;
                    checkNextImage();
                };
                
                pngImg.onerror = function() {
                    // Both formats failed, move to next number
                    checkIndex++;
                    checkNextImage();
                };
                
                pngImg.src = pngPath;
            };
            
            img.src = imagePath;
        }
        
        function finishLoading() {
            if (self.images.length === 0) {
                console.log('No numbered images found, checking common names...');
                checkCommonImages();
            } else {
                console.log('Found ' + self.images.length + ' images');
                resolve();
            }
        }
        
        function checkCommonImages() {
            var commonNames = [
                'background.jpg', 'image1.jpg', 'slide1.jpg',
                'display.jpg', 'photo.jpg', 'img1.jpg'
            ];
            var checked = 0;
            
            for (var i = 0; i < commonNames.length; i++) {
                (function(index) {
                    var img = new Image();
                    var path = self.imagesFolder + commonNames[index];
                    
                    img.onload = function() {
                        self.images.push(path);
                        console.log('Found common image:', path);
                    };
                    
                    img.onerror = function() {
                        // Try PNG version
                        var pngPath = path.replace('.jpg', '.png');
                        var pngImg = new Image();
                        
                        pngImg.onload = function() {
                            self.images.push(pngPath);
                            console.log('Found common image:', pngPath);
                        };
                        
                        pngImg.src = pngPath;
                    };
                    
                    img.src = path;
                    checked++;
                    
                    if (checked === commonNames.length) {
                        // All checked, use placeholder if still empty
                        if (self.images.length === 0) {
                            self.images.push('https://via.placeholder.com/800x450/333/fff?text=Add+images+to+images/+folder');
                            console.log('No images found, using placeholder');
                        }
                        resolve();
                    }
                })(i);
            }
        }
        
        // Start checking images
        checkNextImage();
    });
};

YouTubeKiosk.prototype.setupImageSlideshow = function() {
    if (this.images.length === 0) {
        console.log('No images to display');
        return;
    }
    
    console.log('Setting up slideshow with ' + this.images.length + ' images');
    
    var self = this;
    
    // Show first image immediately
    this.displayCurrentImage();
    
    // Setup timer for slideshow (10 seconds per image)
    this.imageTimer = setInterval(function() {
        self.nextImage();
    }, 10000);
    
    // Also update image timer display
    this.updateImageTimer();
};

YouTubeKiosk.prototype.displayCurrentImage = function() {
    if (this.images.length === 0) return;
    
    var imgElement = document.getElementById('mainImage');

    
    if (!imgElement) {
        console.error('Image element not found');
        return;
    }
    
    var self = this;
    
    // Get current image path
    var imagePath = this.images[this.currentImageIndex];
    
    // Preload image first
    var preloadImg = new Image();
    preloadImg.onload = function() {
        // When loaded, display it with fade effect
        imgElement.style.opacity = '0';
        
        setTimeout(function() {
            imgElement.src = imagePath;
            
            
            // Update counter
            self.updateImageCounter();
            
            // Fade in
            setTimeout(function() {
                imgElement.style.opacity = '1';
            }, 50);
        }, 300);
    };
    
    preloadImg.onerror = function() {
        console.error('Failed to load image:', imagePath);
        // Skip to next image on error
        setTimeout(function() {
            self.nextImage();
        }, 1000);
    };
    
    preloadImg.src = imagePath;
};

YouTubeKiosk.prototype.nextImage = function() {
    if (this.images.length <= 1) return;
    
    this.currentImageIndex = (this.currentImageIndex + 1) % this.images.length;
    this.displayCurrentImage();
};

YouTubeKiosk.prototype.updateImageCounter = function() {
    if (this.images.length === 0) return;
    
    var counterElement = document.getElementById('imageCounter');
    if (counterElement) {
        counterElement.textContent = (this.currentImageIndex + 1) + '/' + this.images.length;
    }
};

YouTubeKiosk.prototype.updateImageTimer = function() {
    if (this.images.length <= 1) return;
    
    var self = this;
    var seconds = 10;
    
    // Update timer every second
    var timerInterval = setInterval(function() {
        seconds--;
        
        if (seconds <= 0) {
            seconds = 10;
        }

    }, 1000);
    
    // Store interval ID to clear later if needed
    this.imageTimerInterval = timerInterval;
};
YouTubeKiosk.prototype.debugImageLoading = function() {
    console.log('=== IMAGE DEBUG INFO ===');
    console.log('Images folder:', this.imagesFolder);
    console.log('Images array:', this.images);
    console.log('Current index:', this.currentImageIndex);
    
    // Test if folder exists
    var testImg = new Image();
    testImg.onload = function() {
        console.log('✅ Images folder is accessible');
    };
    testImg.onerror = function() {
        console.error('❌ Cannot access images folder');
    };
    testImg.src = this.imagesFolder + 'test.jpg';
};
// ==================== UTILITY FUNCTIONS ====================
YouTubeKiosk.prototype.startClock = function() {
    var self = this;
    
    function updateClock() {
        var now = new Date();
        var timeString = now.toLocaleTimeString();
        
        // Update all time displays
        var timeElements = document.querySelectorAll('#currentTime, #headerTime, #footerTime');
        for (var i = 0; i < timeElements.length; i++) {
            if (timeElements[i]) {
                timeElements[i].textContent = timeString;
            }
        }
    }
    
    updateClock();
    setInterval(updateClock, 1000);
};

YouTubeKiosk.prototype.updateStatus = function(message) {
    var statusElement = document.getElementById('status');
    if (statusElement) {
        statusElement.textContent = message;
    }
};

YouTubeKiosk.prototype.showError = function(message) {
    console.error('Kiosk Error:', message);
    
    // Simple error display
    var errorDiv = document.createElement('div');
    errorDiv.style.cssText = `
        position: fixed;
        top: 20px;
        left: 50%;
        transform: translateX(-50%);
        background: rgba(255,0,0,0.9);
        color: white;
        padding: 10px 20px;
        border-radius: 5px;
        z-index: 9999;
        max-width: 80%;
        text-align: center;
    `;
    errorDiv.innerHTML = '<strong>⚠️</strong> ' + message;
    document.body.appendChild(errorDiv);
    
    // Remove after 5 seconds
    setTimeout(function() {
        if (errorDiv.parentNode) {
            errorDiv.parentNode.removeChild(errorDiv);
        }
    }, 5000);
};

YouTubeKiosk.prototype.disableCaptions = function(targetPlayer) {
    if (!targetPlayer || typeof targetPlayer.unloadModule !== 'function') {
        return;
    }

    try {
        targetPlayer.unloadModule('captions');
    } catch (e) {
        // Ignore if module is unavailable or not yet loaded
    }

    try {
        targetPlayer.unloadModule('cc');
    } catch (e) {
        // Ignore legacy module errors
    }
};

YouTubeKiosk.prototype.waitForYouTubeAPI = function(callback) {
    if (window.YT && typeof window.YT.Player === 'function') {
        callback();
        return;
    }

    var self = this;
    var previousOnReady = window.onYouTubeIframeAPIReady;

    window.onYouTubeIframeAPIReady = function() {
        if (typeof previousOnReady === 'function') {
            previousOnReady();
        }
        callback();
    };

    var pollTimer = setInterval(function() {
        if (window.YT && typeof window.YT.Player === 'function') {
            clearInterval(pollTimer);
            callback();
        }
    }, 200);
};

// ==================== START KIOSK ====================
document.addEventListener('DOMContentLoaded', function() {
    // Small delay to ensure DOM is ready
    setTimeout(function() {
        window.kiosk = new YouTubeKiosk();
        window.kiosk.initialize();
    }, 500);
});

// Global function for manual control (optional)
function nextKioskVideo() {
    if (window.kiosk) {
        window.kiosk.nextVideo();
    }
}

function nextKioskImage() {
    if (window.kiosk) {
        window.kiosk.nextImage();
    }

}
