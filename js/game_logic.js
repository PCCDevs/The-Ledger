// =================================================================
// 0. CARD & DECK DATA STRUCTURES
// =================================================================

const RANKS = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'];
const SUITS = ['H', 'D', 'C', 'S']; // Hearts, Diamonds, Clubs, Spades

class Card {
    constructor(rank, suit) {
        this.rank = rank;
        this.suit = suit;
        this.value = this.getCardValue(rank);
        this.chip_value = this.getCardChipValue(rank);
        this.is_selected = false;
    }

    getCardValue(rank) {
        const valueMap = { '2': 2, '3': 3, '4': 4, '5': 5, '6': 6, '7': 7, '8': 8, '9': 9, '10': 10, 'J': 11, 'Q': 12, 'K': 13, 'A': 14 };
        return valueMap[rank];
    }

    getCardChipValue(rank) {
        if (['J', 'Q', 'K', 'A'].includes(rank)) return 15;
        if (rank === '10') return 10;
        return 5;
    }

    toString() {
        return this.rank + this.suit;
    }
}

function createStandardDeck() {
    let deck = [];
    for (const suit of SUITS) {
        for (const rank of RANKS) {
            deck.push(new Card(rank, suit));
        }
    }
    return deck;
}

// Global Game State
const GameState = {
    deck: createStandardDeck(),
    hand: [],
    discard_pile: [],
    active_aspects: [], // Array of active Aspect names (strings)
    current_ap: 0,
    ap_goal: 15000,
    hands_left: 4,
    discards_left: 3,
    currency: 50, // Added for Greed calculation
    max_hand_size: 8, // Base hand size
};


// =================================================================
// 1. ASPECT DEFINITIONS (Sins and Virtues)
// =================================================================
// These are the core powers that modify scoring
const ASPECTS = {
    'Gluttony': {
        type: 'Sin',
        name: 'Gluttony',
        description: 'Multiplies score by 4x if hand has 5+ cards.',
        getMultiplier: (hand, base_mult) => hand.length >= 5 ? base_mult * 4 : base_mult,
        chip_modifier: null,
        penalty: { stat: 'max_hand_size', value: -1 } 
    },

    'Greed': {
        type: 'Sin',
        name: 'Greed',
        description: 'Adds flat A.P. based on currency held.',
        getMultiplier: (hand, base_mult) => base_mult,
        // Adds 10 chip value per $100 currency
        chip_modifier: (hand, base_chips) => base_chips + (Math.floor(GameState.currency / 100) * 10), 
        penalty: { stat: 'shop_cost_mult', value: 0.25 } // Placeholder for future shop logic
    },

    'Humility': {
        type: 'Virtue',
        name: 'Humility',
        description: 'Removes all multipliers, adds +50 flat A.P. to every card.',
        getMultiplier: (hand, base_mult) => 1.0, 
        chip_modifier: (hand, base_chips) => base_chips + (hand.length * 50),
        penalty: null
    },
    // More Aspects go here...
};


// =================================================================
// 2. SHUFFLING AND DRAWING MECHANICS
// =================================================================

/** Shuffles an array in place using the Fisher-Yates algorithm. */
function shuffle(array) {
    let currentIndex = array.length, randomIndex;
    while (currentIndex !== 0) {
        randomIndex = Math.floor(Math.random() * currentIndex);
        currentIndex--;
        [array[currentIndex], array[randomIndex]] = [
            [array[randomIndex], array[currentIndex]][0],
            [array[randomIndex], array[currentIndex]][1]
        ];
    }
    return array;
}

/** Resets the deck by combining the discard pile, shuffling, and putting it back. */
function resetAndShuffleDeck() {
    GameState.deck = GameState.deck.concat(GameState.discard_pile);
    GameState.discard_pile = [];
    shuffle(GameState.deck);
    console.log(`Deck reset and shuffled. Total cards: ${GameState.deck.length}`);
    updateDeckDisplay();
}

/** Draws a specified number of cards from the deck to the hand. */
function drawCards(numCards) {
    let drawnCount = 0;
    while (drawnCount < numCards && GameState.hand.length < GameState.max_hand_size) {
        if (GameState.deck.length === 0) {
            if (GameState.discard_pile.length > 0) {
                resetAndShuffleDeck();
            } else {
                console.warn("Cannot draw card: Deck and discard pile are empty.");
                break;
            }
        }
        
        const card = GameState.deck.pop();
        GameState.hand.push(card);
        drawnCount++;
    }
    renderHand();
}


// =================================================================
// 3. CORE GAME LOGIC (SCORING & PLAY)
// =================================================================

/**
 * Calculates the score of a played hand, applying Aspect modifications.
 * Placeholder function as full poker hand logic is complex.
 */
function getHandScore(hand_cards) {
    if (hand_cards.length === 0) return 0;

    // --- A. Base Calculation ---
    // 1. Calculate Base Chip Value (Sum of all cards)
    let base_chips = hand_cards.reduce((sum, card) => sum + card.chip_value, 0);
    
    // 2. Base Multiplier (Simulate finding a good hand like a Flush)
    let base_score_value = 50; // Flat base score for playing anything
    let base_multiplier = 1.0; 

    // **PLACEHOLDER FOR POKER HAND RECOGNITION:**
    // In a real game, this is where you'd check for straights, flushes, etc., 
    // and assign a higher base_score_value and base_multiplier.
    if (hand_cards.length >= 5 && hand_cards.every(c => c.suit === hand_cards[0].suit)) {
        base_score_value = 1000; // Simulating a Flush
        base_multiplier = 4.0; 
    }
    
    // --- B. Aspect Modification ---
    let final_chips = base_chips;
    let final_multiplier = base_multiplier;

    for (const aspectName of GameState.active_aspects) {
        const aspect = ASPECTS[aspectName];
        
        // Apply Chip Modifiers
        if (aspect.chip_modifier) {
             // Pass current chips and calculate new chips
            final_chips = aspect.chip_modifier(hand_cards, final_chips);
        }

        // Apply Multiplier Modifiers
        if (aspect.getMultiplier) {
             // Pass current multiplier and calculate new multiplier
            final_multiplier = aspect.getMultiplier(hand_cards, final_multiplier);
        }
    }
    
    // --- C. Final Score ---
    // Score is calculated as (Base Score + Final Chips) * Final Multiplier
    const final_ap_score = (base_score_value + final_chips) * final_multiplier;
    return Math.round(final_ap_score);
}

/**
 * Executes the play action: scores, discards cards, draws replacements, and updates state.
 */
function playHand() {
    const selectedCards = GameState.hand.filter(card => card.is_selected);
    
    if (selectedCards.length === 0) {
        alert("Please select at least one card to play.");
        return;
    }
    if (GameState.hands_left <= 0) {
        alert("No hands left this round!");
        return;
    }

    const score = getHandScore(selectedCards);
    
    // 1. Update Game State
    GameState.current_ap += score;
    GameState.hands_left -= 1;
    
    // 2. Move played cards to discard pile
    GameState.hand = GameState.hand.filter(card => !card.is_selected);
    GameState.discard_pile = GameState.discard_pile.concat(selectedCards);
    
    // 3. Draw replacements to refill hand up to max size
    const cardsToDraw = GameState.max_hand_size - GameState.hand.length;
    drawCards(cardsToDraw); 

    // 4. Update UI
    updateStatusDisplay();
    
    console.log(`Played Hand: ${selectedCards.map(c => c.toString()).join(', ')}`);
    alert(`Hand played! Scored: ${score.toLocaleString()} A.P.`);

    // Check for round win/loss logic here
}


// Function to simulate discarding unselected cards
function discardCards() {
    if (GameState.discards_left <= 0) {
        alert("No discards left this round!");
        return;
    }
    
    const cardsToDiscard = GameState.hand.filter(card => card.is_selected);
    if (cardsToDiscard.length === 0) {
        alert("Select cards in your hand to discard them.");
        return;
    }

    // 1. Update State
    GameState.discards_left -= 1;
    
    // 2. Move discarded cards to discard pile
    GameState.hand = GameState.hand.filter(card => !card.is_selected);
    GameState.discard_pile = GameState.discard_pile.concat(cardsToDiscard);

    // 3. Draw replacements
    const cardsToDraw = cardsToDiscard.length;
    drawCards(cardsToDraw);

    // 4. Update UI
    updateStatusDisplay();
    alert(`Discarded ${cardsToDraw} cards.`);
}


// =================================================================
// 4. UI RENDERING AND INITIALIZATION
// =================================================================

const HAND_AREA = document.getElementById('hand-area');
const DECK_COUNT_DISPLAY = document.querySelector('#deck-area div:nth-child(2)');
const DISCARD_COUNT_DISPLAY = document.querySelector('#deck-area div:nth-child(3)');

function updateStatusDisplay() {
    document.getElementById('current-ap').innerText = GameState.current_ap.toLocaleString();
    document.getElementById('hands-left').innerText = GameState.hands_left;
    document.getElementById('discards-left').innerText = GameState.discards_left;
    updateDeckDisplay();
}

/** Creates the HTML element for a single card. */
function createCardElement(card, index) {
    const element = document.createElement('div');
    element.className = 'card';
    element.innerHTML = `<span class="card-text">${card.rank} ${card.suit}</span>`; // Display rank and suit
    element.dataset.index = index;
    
    element.onclick = () => {
        card.is_selected = !card.is_selected;
        element.classList.toggle('selected', card.is_selected);
    };
    
    // Simple color coding for suits
    if (card.suit === 'H' || card.suit === 'D') {
        element.style.color = 'red';
    }

    // If the card was previously selected (and wasn't discarded/played), keep the style
    if (card.is_selected) {
        element.classList.add('selected');
    }

    return element;
}

/** Clears and re-renders the player's hand based on GameState.hand. */
function renderHand() {
    HAND_AREA.innerHTML = '<h3>Your Hand</h3>';
    GameState.hand.forEach((card, index) => {
        HAND_AREA.appendChild(createCardElement(card, index));
    });
}

/** Updates the Deck and Discard counters. */
function updateDeckDisplay() {
    DECK_COUNT_DISPLAY.innerText = `Deck Count: ${GameState.deck.length}`;
    DISCARD_COUNT_DISPLAY.innerText = `Discard Pile: ${GameState.discard_pile.length}`;
}

function initializeGame() {
    console.log("Initializing The Ledger...");
    
    // **Initial Setup**
    // 1. Apply permanent penalties from starting Aspects (e.g., if Gluttony starts active)
    GameState.max_hand_size += ASPECTS['Gluttony'].penalty.value; // Reduces hand size by 1
    
    // 2. Initial Shuffle & Draw
    resetAndShuffleDeck(); // Initial shuffle
    drawCards(GameState.max_hand_size); 
    
    // 3. Initial UI Update
    document.getElementById('ap-goal').innerText = GameState.ap_goal.toLocaleString();
    updateStatusDisplay();
    
    // 4. Update Aspect Display (Placeholder)
    document.getElementById('active-aspects-list').innerHTML = GameState.active_aspects
        .map(name => `<div class="card ${ASPECTS[name].type.toLowerCase()}-aspect" style="width: 100%; height: 50px; margin-bottom: 5px;">${name} Aspect</div>`)
        .join('');

    console.log(`Starting Max Hand Size: ${GameState.max_hand_size}`);
}

// Attach functions to the global scope so the HTML can access them
window.playHand = playHand;
window.discardCards = discardCards;


// Run the initialization when the window loads
window.onload = initializeGame;
