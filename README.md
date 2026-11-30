**Stock Sentiment Web-app**

This is a stock sentiment analyzer website using a neural network.

**Guide**

User visits webpage, inputs a stock ticker, and receives a prediction. 
The user can also pin stocks to a "watchlist" page.

**Implementation**

Frontend
 - ReactJS
 - HTML
 - CSS
   
Backend
 - Python
   
Datasets/packages
- huggingface
- ALPACA API
  
APIs
 - Flask (React calls `/api/stocks/<ticker>`)

Historical prices come from Alpaca through Flask. See
[backend setup](Backend/FLASKAPI.md) for server-side credentials and local startup.
The chart shows completed, split-adjusted daily closes over 90 calendar days.
The FiQA text-sentiment model has no price-bar training interval to match.
