class Api::SearchesController < ApplicationController
  def show
    render json: camelize(QuickSearch.call(params[:q]))
  end
end
